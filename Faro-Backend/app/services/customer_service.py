import logging
from collections import defaultdict
from typing import Any, Dict, List, Optional

from app.core.exceptions import EntityNotFoundError, InvalidParameterError
from app.integrations.frappe.client import frappe_client
from app.schemas.customer import (
    CustomerFinancialSummary,
    CustomerFullProfileResponse,
    CustomerProfileHeader,
    CustomerQuickViewResponse,
    CustomerQuickViewScores,
    CustomerQuickViewWhat,
    CustomerQuickViewWho,
    CustomerQuickViewWhy,
    LiveSignalItem,
    PriorityCustomerItem,
    PriorityQueueResponse,
    SummaryKPIs,
    LLMInsight,
)
from app.services.signal_engine import (
    calculate_portfolio_value_percentiles,
    evaluate_customer,
)
from app.llm import llm_service
from app.services.frappe_service import frappe_service

logger = logging.getLogger("faro.customer_service")


class CustomerService:
    def __init__(self):
        self.client = frappe_client

    def get_portfolio_priority_queue(
        self,
        search: Optional[str] = None,
        risk_filter: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> PriorityQueueResponse:
        """
        Fetches all active loans and related operational signals from Frappe NBFC,
        groups them by customer/applicant, evaluates the deterministic Signal Engine,
        ranks them by Priority Score, and returns the typed Priority Queue.
        """
        if limit < 1 or limit > 200:
            raise InvalidParameterError(
                detail="Limit must be between 1 and 200",
                parameter_name="limit",
            )
        if offset < 0:
            raise InvalidParameterError(
                detail="Offset must be non-negative",
                parameter_name="offset",
            )

        # 1. Fetch all loans
        loan_fields = [
            "name",
            "applicant",
            "loan_amount",
            "disbursed_amount",
            "status",
            "days_past_due",
            "is_npa",
            "manual_npa",
            "loan_restructure_count",
            "written_off_amount",
            "loan_product",
            "posting_date",
            "rate_of_interest",
        ]
        loans = self.client.get_list(
            doctype="Loan",
            fields=loan_fields,
            limit_page_length=500,
            order_by="creation desc",
        )

        product_map = frappe_service.get_loan_product_map()
        for loan in loans:
            raw_prod = loan.get("loan_product")
            if raw_prod:
                loan["loan_product"] = product_map.get(raw_prod, raw_prod)

        # 2. Group loans by applicant (Customer)
        loans_by_customer: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        for loan in loans:
            applicant = loan.get("applicant")
            if applicant:
                loans_by_customer[applicant].append(loan)

        # 3. Fetch Customer records
        customer_fields = [
            "name",
            "customer_name",
            "customer_type",
            "customer_group",
            "territory",
            "market_segment",
            "industry",
        ]
        customer_list = self.client.get_list(
            doctype="Customer",
            fields=customer_fields,
            limit_page_length=500,
        )
        customer_map = {c.get("name"): c for c in customer_list if c.get("name")}

        # 4. Fetch overdue Loan Repayment Schedules
        schedules = self.client.get_list(
            doctype="Loan Repayment Schedule",
            fields=["name", "loan", "total_installments_overdue"],
            filters={"total_installments_overdue": [">", 0]},
            limit_page_length=500,
        )
        schedules_by_loan: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        for sched in schedules:
            l_name = sched.get("loan")
            if l_name:
                schedules_by_loan[l_name].append(sched)

        # 5. Fetch outstanding Loan Demands
        demands = self.client.get_list(
            doctype="Loan Demand",
            fields=["name", "loan", "outstanding_amount", "demand_date"],
            filters={"outstanding_amount": [">", 0]},
            limit_page_length=500,
        )
        demands_by_loan: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        for d in demands:
            l_name = d.get("loan")
            if l_name:
                demands_by_loan[l_name].append(d)

        # 6. Fetch open service tickets (Issues)
        issues = self.client.get_list(
            doctype="Issue",
            fields=["name", "customer", "status", "priority", "subject", "opening_date"],
            filters={"status": ["in", ["Open", "Replied"]]},
            limit_page_length=500,
        )
        issues_by_customer: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        for iss in issues:
            c_name = iss.get("customer")
            if c_name:
                issues_by_customer[c_name].append(iss)

        # 7. Compute customer exposure & portfolio percentiles
        customers_exposure: Dict[str, float] = {}
        for cust_id, cust_loans in loans_by_customer.items():
            customers_exposure[cust_id] = sum(
                float(l.get("disbursed_amount") or l.get("loan_amount") or 0.0)
                for l in cust_loans
            )
        portfolio_percentiles = calculate_portfolio_value_percentiles(customers_exposure)

        # 8. Evaluate each customer via Signal Engine
        evaluated_queue: List[Dict[str, Any]] = []
        for cust_id, cust_loans in loans_by_customer.items():
            customer_doc = customer_map.get(
                cust_id,
                {"name": cust_id, "customer_name": cust_id}
            )

            cust_schedules: List[Dict[str, Any]] = []
            cust_demands: List[Dict[str, Any]] = []
            for l in cust_loans:
                lname = l.get("name")
                if lname:
                    cust_schedules.extend(schedules_by_loan.get(lname, []))
                    cust_demands.extend(demands_by_loan.get(lname, []))

            cust_issues = issues_by_customer.get(cust_id, [])

            eval_res = evaluate_customer(
                customer=customer_doc,
                loans=cust_loans,
                repayment_schedules=cust_schedules,
                demands=cust_demands,
                issues=cust_issues,
                portfolio_value_percentiles=portfolio_percentiles,
            )
            evaluated_queue.append(eval_res.model_dump())

        # 9. Sort by Priority Score DESC, then Signal Score DESC, then Total Exposure DESC
        evaluated_queue.sort(
            key=lambda x: (
                x["priority_score"],
                x["signal_score"],
                x["total_exposure"],
            ),
            reverse=True,
        )

        # 10. Assign ordinal ranks
        for idx, item in enumerate(evaluated_queue, start=1):
            item["rank"] = idx

        # 11. Calculate summary KPIs for the dashboard
        total_customers = len(evaluated_queue)
        critical_count = sum(1 for x in evaluated_queue if x["risk_level"] == "Critical Risk")
        high_risk_count = sum(1 for x in evaluated_queue if x["risk_level"] == "High Risk")
        medium_risk_count = sum(1 for x in evaluated_queue if x["risk_level"] == "Medium Risk")
        low_risk_count = sum(1 for x in evaluated_queue if x["risk_level"] == "Low Risk")
        at_risk_exposure = sum(
            x["total_exposure"]
            for x in evaluated_queue
            if x["risk_level"] in ["Critical Risk", "High Risk"]
        )
        action_needed_count = sum(
            1 for x in evaluated_queue if x["urgency_level"] in ["IMMEDIATE", "HIGH"]
        )

        live_signals: List[LiveSignalItem] = [
            LiveSignalItem(
                customer_id=item["customer_id"],
                customer_name=item["customer_name"],
                primary_signal=item["primary_signal"],
                urgency_level=item["urgency_level"],
                risk_level=item["risk_level"],
                action_label=item["recommended_action"]["label"],
                timeframe=item["recommended_action"]["timeframe"],
                loan_product=item["primary_loan"]["loan_product"] if item.get("primary_loan") and item["primary_loan"].get("loan_product") else "General",
                customer_group=item["customer_group"],
                total_exposure=item["total_exposure"],
            )
            for item in evaluated_queue
            if item["urgency_level"] in ["IMMEDIATE", "HIGH"]
        ]

        # 12. Apply filters
        filtered_queue = evaluated_queue

        if risk_filter and risk_filter.lower() != "all":
            clean_filter = risk_filter.strip().lower()
            filtered_queue = [
                x for x in filtered_queue
                if clean_filter in x["risk_level"].lower()
            ]

        if search:
            query = search.strip().lower()
            filtered_queue = [
                x for x in filtered_queue
                if query in x["customer_name"].lower()
                or query in x["customer_id"].lower()
                or (x.get("primary_loan") and query in str(x["primary_loan"].get("name", "")).lower())
                or query in x.get("industry", "").lower()
            ]

        paginated_raw = filtered_queue[offset : offset + limit]
        items = [PriorityCustomerItem.model_validate(x) for x in paginated_raw]

        summary_kpis = SummaryKPIs(
            total_customers=total_customers,
            action_needed_count=action_needed_count,
            critical_risk_count=critical_count,
            high_risk_count=high_risk_count,
            medium_risk_count=medium_risk_count,
            low_risk_count=low_risk_count,
            at_risk_exposure=at_risk_exposure,
        )

        return PriorityQueueResponse(
            total=len(filtered_queue),
            unfiltered_total=total_customers,
            limit=limit,
            offset=offset,
            summary_kpis=summary_kpis,
            live_signals=live_signals,
            items=items,
        )

    def _get_customer_contact_and_address(
        self, customer_name: str, customer_doc: Dict[str, Any]
    ) -> Dict[str, str]:
        """
        Fetch registered physical address, registered email, and registered phone from Frappe.
        Checks Customer doc fields, customer_primary_address/contact, linked Address/Contact via Dynamic Link.
        """
        import re

        email_id = str(customer_doc.get("email_id") or "").strip()
        mobile_no = str(customer_doc.get("mobile_no") or "").strip()
        primary_address = str(customer_doc.get("primary_address") or "").strip()

        # Clean HTML from primary_address if present
        if primary_address and ("<" in primary_address or "\n" in primary_address):
            cleaned_addr = re.sub(r"<[^>]+>", ", ", primary_address)
            primary_address = ", ".join(
                [part.strip() for part in cleaned_addr.split(",") if part.strip()]
            )

        # 1. Check Address if primary_address is missing
        if not primary_address:
            addr_doc = None
            if customer_doc.get("customer_primary_address"):
                try:
                    addr_doc = self.client.get_doc(
                        "Address", customer_doc["customer_primary_address"]
                    )
                except Exception as exc:
                    logger.debug(f"Error fetching Address by customer_primary_address: {exc}")

            if not addr_doc:
                for candidate in [customer_name, customer_doc.get("customer_name")]:
                    if not candidate:
                        continue
                    try:
                        addrs = self.client.get_list(
                            doctype="Address",
                            filters={"address_title": candidate},
                            fields=[
                                "name",
                                "address_line1",
                                "address_line2",
                                "city",
                                "state",
                                "pincode",
                                "country",
                                "email_id",
                                "phone",
                            ],
                            limit_page_length=1,
                        )
                        if addrs:
                            addr_doc = addrs[0]
                            break
                    except Exception as exc:
                        logger.debug(f"Error fetching Address by title {candidate}: {exc}")

            if not addr_doc:
                try:
                    dyn = self.client.get_list(
                        doctype="Dynamic Link",
                        filters={
                            "link_doctype": "Customer",
                            "link_name": customer_name,
                            "parenttype": "Address",
                        },
                        limit_page_length=1,
                    )
                    if dyn:
                        link_doc = self.client.get_doc("Dynamic Link", dyn[0]["name"])
                        if link_doc.get("parent"):
                            addr_doc = self.client.get_doc("Address", link_doc["parent"])
                except Exception as exc:
                    logger.debug(f"Error fetching Address by Dynamic Link {customer_name}: {exc}")

            if addr_doc:
                parts = [
                    addr_doc.get("address_line1"),
                    addr_doc.get("address_line2"),
                    addr_doc.get("city"),
                    addr_doc.get("state"),
                    addr_doc.get("pincode"),
                    addr_doc.get("country"),
                ]
                valid_parts = [
                    str(p).strip()
                    for p in parts
                    if p and str(p).strip() and str(p).strip().lower() != "none"
                ]
                primary_address = ", ".join(valid_parts)
                if not email_id and addr_doc.get("email_id"):
                    email_id = str(addr_doc["email_id"]).strip()
                if not mobile_no and addr_doc.get("phone"):
                    mobile_no = str(addr_doc["phone"]).strip()

        # 2. Check Contact if email or mobile is missing
        if not email_id or not mobile_no:
            contact_doc = None
            if customer_doc.get("customer_primary_contact"):
                try:
                    contact_doc = self.client.get_doc(
                        "Contact", customer_doc["customer_primary_contact"]
                    )
                except Exception as exc:
                    logger.debug(f"Error fetching Contact by customer_primary_contact: {exc}")

            if not contact_doc:
                try:
                    dyn = self.client.get_list(
                        doctype="Dynamic Link",
                        filters={
                            "link_doctype": "Customer",
                            "link_name": customer_name,
                            "parenttype": "Contact",
                        },
                        limit_page_length=1,
                    )
                    if dyn:
                        link_doc = self.client.get_doc("Dynamic Link", dyn[0]["name"])
                        if link_doc.get("parent"):
                            contact_doc = self.client.get_doc("Contact", link_doc["parent"])
                except Exception as exc:
                    logger.debug(f"Error fetching Contact by Dynamic Link {customer_name}: {exc}")

            if contact_doc:
                if not email_id:
                    email_id = str(contact_doc.get("email_id") or "").strip()
                    if not email_id and contact_doc.get("email_ids"):
                        for em in contact_doc["email_ids"]:
                            if em.get("email_id"):
                                email_id = str(em["email_id"]).strip()
                                break
                if not mobile_no:
                    mobile_no = str(
                        contact_doc.get("mobile_no") or contact_doc.get("phone") or ""
                    ).strip()
                    if not mobile_no and contact_doc.get("phone_nos"):
                        for ph in contact_doc["phone_nos"]:
                            if ph.get("phone"):
                                mobile_no = str(ph["phone"]).strip()
                                break

        return {
            "email_id": email_id,
            "mobile_no": mobile_no,
            "primary_address": primary_address,
        }

    def _get_customer_eval_data(self, customer_id: str):
        """
        Internal helper to fetch customer docs, loans, schedules, demands, and issues,
        then run the Signal Engine evaluation.
        """
        if not customer_id or not customer_id.strip():
            raise InvalidParameterError(
                detail="Customer ID is required",
                parameter_name="customer_id",
            )

        # 1. Fetch Customer record
        customer_doc = None
        try:
            customer_doc = self.client.get_doc(doctype="Customer", name=customer_id)
        except EntityNotFoundError:
            # Try matching by name or customer_name in customer list
            try:
                customers = self.client.get_list(
                    doctype="Customer",
                    filters={"name": customer_id},
                    limit_page_length=1,
                )
                if not customers:
                    customers = self.client.get_list(
                        doctype="Customer",
                        filters={"customer_name": customer_id},
                        limit_page_length=1,
                    )
                if customers:
                    customer_doc = customers[0]
            except Exception as exc:
                logger.warning(f"Error checking customer list for {customer_id}: {exc}")
                customer_doc = None

        if not customer_doc:
            raise EntityNotFoundError(
                detail=f"Customer '{customer_id}' not found",
                entity_name="Customer",
                entity_id=customer_id,
            )

        # 2. Fetch Loans for this applicant
        loan_fields = [
            "name",
            "applicant",
            "loan_amount",
            "disbursed_amount",
            "status",
            "days_past_due",
            "is_npa",
            "manual_npa",
            "loan_restructure_count",
            "written_off_amount",
            "loan_product",
            "posting_date",
            "rate_of_interest",
            "monthly_repayment_amount",
            "repayment_periods",
            "company",
        ]
        loans = self.client.get_list(
            doctype="Loan",
            fields=loan_fields,
            filters={"applicant": customer_id},
            limit_page_length=50,
        )

        product_map = frappe_service.get_loan_product_map()
        for loan in loans:
            raw_prod = loan.get("loan_product")
            if raw_prod:
                loan["loan_product"] = product_map.get(raw_prod, raw_prod)

        loan_names = [l["name"] for l in loans if l.get("name")]

        # 3. Fetch Schedules for these loans
        schedules: List[Dict[str, Any]] = []
        demands: List[Dict[str, Any]] = []
        if loan_names:
            try:
                schedules = self.client.get_list(
                    doctype="Loan Repayment Schedule",
                    fields=["name", "loan", "total_installments_overdue", "status", "monthly_repayment_amount"],
                    filters={"loan": ["in", loan_names]},
                    limit_page_length=200,
                )
            except Exception as exc:
                logger.warning(f"Error fetching schedules for quick view customer {customer_id}: {exc}")
                schedules = []

            try:
                demands = self.client.get_list(
                    doctype="Loan Demand",
                    fields=["name", "loan", "outstanding_amount", "demand_date"],
                    filters={"loan": ["in", loan_names]},
                    limit_page_length=200,
                )
            except Exception as exc:
                logger.warning(f"Error fetching demands for quick view customer {customer_id}: {exc}")
                demands = []

        # 4. Fetch Issues for this customer
        try:
            issues = self.client.get_list(
                doctype="Issue",
                fields=["name", "customer", "status", "priority", "subject", "opening_date", "description"],
                filters={"customer": customer_id},
                limit_page_length=50,
            )
        except Exception as exc:
            logger.warning(f"Error fetching issues for quick view customer {customer_id}: {exc}")
            issues = []

        # 5. Evaluate via Signal Engine
        eval_res = evaluate_customer(
            customer=customer_doc,
            loans=loans,
            repayment_schedules=schedules,
            demands=demands,
            issues=issues,
        )

        return eval_res, loans, issues

    def get_customer_quick_view(self, customer_id: str, include_ai: bool = True) -> CustomerQuickViewResponse:
        """
        Returns full WHO / WHY / WHAT payload for a single customer drawer.
        When include_ai=False, skips LLM calls and returns immediately (< 20ms).
        """
        eval_res, loans, issues = self._get_customer_eval_data(customer_id)

        who_obj = CustomerQuickViewWho(
            customer_name=eval_res.customer_name,
            customer_type=eval_res.customer_type,
            customer_group=eval_res.customer_group,
            market_segment=eval_res.market_segment,
            territory=eval_res.territory,
            industry=eval_res.industry,
            total_exposure=eval_res.total_exposure,
            loan_count=eval_res.loan_count,
            primary_loan=eval_res.primary_loan.model_dump() if eval_res.primary_loan else None,
            loans=loans,
        )

        why_obj = CustomerQuickViewWhy(
            signals=eval_res.signals,
            primary_signal=eval_res.primary_signal,
            signals_count=eval_res.signals_count,
            health_score=eval_res.health_score,
            signal_score=eval_res.signal_score,
            risk_level=eval_res.risk_level,
            family_scores=eval_res.family_scores,
            issues=issues,
        )

        what_obj = CustomerQuickViewWhat(
            recommended_action=eval_res.recommended_action,
            conversation_guidance=eval_res.conversation_guidance,
        )

        scores_obj = CustomerQuickViewScores(
            priority_score=eval_res.priority_score,
            signal_score=eval_res.signal_score,
            value_score=eval_res.value_score,
            urgency_score=eval_res.urgency_score,
            health_score=eval_res.health_score,
            risk_level=eval_res.risk_level,
            urgency_level=eval_res.urgency_level,
        )

        # 6. Optional LLM Risk Reasons
        llm_insight = None
        if include_ai:
            llm_insight = llm_service.get_quick_view_insight(eval_res)
            why_obj.risk_reasons = llm_insight.risk_reasons

        return CustomerQuickViewResponse(
            customer_id=customer_id,
            who=who_obj,
            why=why_obj,
            what=what_obj,
            scores=scores_obj,
            llm=llm_insight,
        )

    def get_customer_quick_view_ai_insights(self, customer_id: str) -> LLMInsight:
        """
        Independently generates LLM-powered risk reasons for a customer.
        Used by the frontend to asynchronously load AI insight cards without blocking the drawer UI.
        """
        eval_res, _, _ = self._get_customer_eval_data(customer_id)
        return llm_service.get_quick_view_insight(eval_res)

    def get_customer_full_profile(self, customer_id: str, include_ai: bool = True) -> CustomerFullProfileResponse:
        """
        Returns complete customer dossier for the dedicated Full Profile Page.
        When include_ai=False, skips LLM generation and returns immediately.
        Raises EntityNotFoundError if customer does not exist.
        """
        if not customer_id or not customer_id.strip():
            raise InvalidParameterError(
                detail="Customer ID is required",
                parameter_name="customer_id",
            )

        # 1. Fetch Customer record
        customer_doc = None
        try:
            customer_doc = self.client.get_doc(doctype="Customer", name=customer_id)
        except EntityNotFoundError:
            try:
                customers = self.client.get_list(
                    doctype="Customer",
                    fields=[
                        "name", "customer_name", "customer_type", "customer_group",
                        "territory", "market_segment", "industry", "mobile_no",
                        "email_id", "primary_address", "customer_primary_address",
                        "customer_primary_contact", "tax_id", "website", "creation"
                    ],
                    filters={"name": customer_id},
                    limit_page_length=1,
                )
                if not customers:
                    customers = self.client.get_list(
                        doctype="Customer",
                        fields=[
                            "name", "customer_name", "customer_type", "customer_group",
                            "territory", "market_segment", "industry", "mobile_no",
                            "email_id", "primary_address", "customer_primary_address",
                            "customer_primary_contact", "tax_id", "website", "creation"
                        ],
                        filters={"customer_name": customer_id},
                        limit_page_length=1,
                    )
                if customers:
                    customer_doc = customers[0]
            except Exception as exc:
                logger.warning(f"Error checking customer list for full profile {customer_id}: {exc}")
                customer_doc = None

        if not customer_doc:
            raise EntityNotFoundError(
                detail=f"Customer '{customer_id}' not found",
                entity_name="Customer",
                entity_id=customer_id,
            )

        # 2. Fetch all loans for this customer
        loan_fields = [
            "name", "applicant", "loan_amount", "disbursed_amount", "status",
            "days_past_due", "is_npa", "manual_npa", "loan_restructure_count",
            "written_off_amount", "loan_product", "posting_date", "rate_of_interest",
            "monthly_repayment_amount", "repayment_periods", "repayment_frequency",
            "company",
        ]
        loans = self.client.get_list(
            doctype="Loan",
            fields=loan_fields,
            filters={"applicant": customer_id},
            limit_page_length=100,
            order_by="creation desc",
        )

        product_map = frappe_service.get_loan_product_map()
        for loan in loans:
            raw_prod = loan.get("loan_product")
            if raw_prod:
                loan["loan_product"] = product_map.get(raw_prod, raw_prod)

        loan_names = [l["name"] for l in loans if l.get("name")]

        # 3. Fetch Schedules, Demands, and Repayments
        schedules: List[Dict[str, Any]] = []
        demands: List[Dict[str, Any]] = []
        repayments: List[Dict[str, Any]] = []

        if loan_names:
            try:
                schedules = self.client.get_list(
                    doctype="Loan Repayment Schedule",
                    fields=[
                        "name", "loan", "total_installments_paid", "total_installments_raised",
                        "total_installments_overdue", "status", "monthly_repayment_amount",
                        "repayment_start_date", "maturity_date"
                    ],
                    filters={"loan": ["in", loan_names]},
                    limit_page_length=200,
                )
            except Exception as exc:
                logger.warning(f"Error fetching schedules for full profile customer {customer_id}: {exc}")
                schedules = []

            try:
                demands = self.client.get_list(
                    doctype="Loan Demand",
                    fields=[
                        "name", "loan", "applicant", "demand_date", "demand_type", "demand_subtype",
                        "demand_amount", "paid_amount", "waived_amount", "outstanding_amount"
                    ],
                    filters={"loan": ["in", loan_names]},
                    limit_page_length=200,
                    order_by="demand_date desc",
                )
            except Exception as exc:
                logger.warning(f"Error fetching demands for full profile customer {customer_id}: {exc}")
                demands = []

            try:
                repayments = self.client.get_list(
                    doctype="Loan Repayment",
                    fields=[
                        "name", "against_loan", "applicant", "posting_date",
                        "amount_paid", "principal_amount_paid", "total_interest_paid",
                        "shortfall_amount", "penalty_amount", "repayment_type"
                    ],
                    filters={"against_loan": ["in", loan_names]},
                    limit_page_length=200,
                    order_by="posting_date desc",
                )
            except Exception as exc:
                logger.warning(f"Error fetching repayments for full profile customer {customer_id}: {exc}")
                repayments = []

        # 4. Fetch service issues
        try:
            issues = self.client.get_list(
                doctype="Issue",
                fields=["name", "customer", "status", "priority", "subject", "opening_date", "description"],
                filters={"customer": customer_id},
                limit_page_length=100,
                order_by="opening_date desc",
            )
        except Exception as exc:
            logger.warning(f"Error fetching issues for full profile customer {customer_id}: {exc}")
            issues = []

        # 5. Evaluate deterministic signals
        eval_res = evaluate_customer(
            customer=customer_doc,
            loans=loans,
            repayment_schedules=schedules,
            demands=demands,
            issues=issues,
        )

        # 6. Aggregate financials
        total_sanctioned = sum(float(l.get("loan_amount") or 0.0) for l in loans)
        total_disbursed = sum(float(l.get("disbursed_amount") or 0.0) for l in loans)
        total_outstanding_demand = sum(float(d.get("outstanding_amount") or 0.0) for d in demands)
        total_repaid = sum(float(r.get("amount_paid") or 0.0) for r in repayments)
        total_shortfall = sum(float(r.get("shortfall_amount") or 0.0) for r in repayments)

        # Fetch and enrich registered address, email, and phone from Frappe
        contact_and_address = self._get_customer_contact_and_address(
            customer_name=customer_doc.get("name") or customer_id,
            customer_doc=customer_doc,
        )

        customer_header = CustomerProfileHeader(
            name=customer_doc.get("name") or customer_id,
            customer_name=customer_doc.get("customer_name") or customer_id,
            customer_type=customer_doc.get("customer_type") or "Company",
            customer_group=customer_doc.get("customer_group") or "Commercial",
            market_segment=customer_doc.get("market_segment") or "Middle Income",
            territory=customer_doc.get("territory") or "India",
            industry=customer_doc.get("industry") or "",
            mobile_no=contact_and_address["mobile_no"],
            email_id=contact_and_address["email_id"],
            primary_address=contact_and_address["primary_address"],
            tax_id=customer_doc.get("tax_id") or "",
            website=customer_doc.get("website") or "",
            creation=str(customer_doc.get("creation") or ""),
        )

        financial_summary = CustomerFinancialSummary(
            total_sanctioned=total_sanctioned,
            total_disbursed=total_disbursed,
            total_outstanding_demand=total_outstanding_demand,
            total_repaid=total_repaid,
            total_shortfall=total_shortfall,
            active_loans_count=len([l for l in loans if l.get("status") in ["Active", "Disbursed"]]),
            total_loans_count=len(loans),
        )

        # 7. Optional LLM Profile Insights (Risk Reasons + Recommended Actions)
        llm_insight = None
        if include_ai:
            llm_insight = llm_service.get_profile_insight(eval_res)

        return CustomerFullProfileResponse(
            customer_id=customer_id,
            customer=customer_header,
            financial_summary=financial_summary,
            loans=loans,
            schedules=schedules,
            demands=demands,
            repayments=repayments,
            issues=issues,
            evaluation=eval_res.model_dump(),
            llm=llm_insight,
        )

    def get_customer_full_profile_ai_insights(self, customer_id: str) -> LLMInsight:
        """
        Independently generates LLM-powered risk reasons and recommended actions for a customer profile.
        Used by the frontend to asynchronously load AI insight cards without blocking the profile page UI.
        """
        eval_res, _, _ = self._get_customer_eval_data(customer_id)
        return llm_service.get_profile_insight(eval_res)


customer_service = CustomerService()
