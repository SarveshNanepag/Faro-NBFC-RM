# Faro: Relationship Manager AI Copilot

## Problem Statement
Relationship Managers (RMs) in NBFCs manage large customer portfolios and are responsible for maintaining relationships, retaining valuable customers, and identifying further business opportunities. To perform these activities, RMs rely on information available across multiple business systems such as CRM, Loan Management Systems (LMS), payment and transaction systems, service platforms, and customer engagement channels.

Although these systems contain valuable customer information, RMs often need to manually review and interpret data from multiple sources to understand a customer's current situation. When an RM manages hundreds of customers, continuously monitoring all of them and identifying which customers require immediate attention becomes challenging.

This creates a key business gap: the organization has customer data, but the RM may not have a simple and timely way to convert that data into actionable decisions.

## Proposed Solution
Faro is an AI-powered Relationship Manager Copilot that helps bridge this gap. Faro brings together relevant customer signals from connected systems, analyzes customer behavior, identifies concerning patterns, evaluates potential disengagement risk and business importance, and provides the RM with a prioritized list of customers requiring attention.

Faro aims to answer three key questions:
1. **Who should I focus on?**
   → Provides a prioritized list of customers requiring attention.
2. **Why should I focus on them?**
   → Provides the key reasons/signals that resulted in the customer being prioritized.
3. **What should I do next?**
   → Provides recommended next-best actions and conversation guidance for the RM.

The overall objective is to help RMs move from manually analyzing large amounts of customer data to taking timely, informed, and proactive actions based on AI-assisted insights.

## Tech Stack
- **Frontend**: React + Tailwind CSS
- **Backend**: Python + FastAPI
- **Database**: PostgreSQL (using SQLAlchemy & Alembic)
- **Data Source**: Frappe Platform (Frappe Lending & Frappe CRM). Designed as an integration layer so that it can easily scale to other systems in the future.

## Architecture & Data Flow
Faro is built with a clear separation of concerns, ensuring scalability and maintainability:

1. **FastAPI is the Single API Boundary:**
   The frontend (React) communicates **only** with the FastAPI backend. It never talks directly to Frappe or PostgreSQL. The backend acts as the orchestrator of Faro's business logic.
2. **Multiple Sources of Truth:**
   - **Frappe** is the external system of record for core business data (customers, loans, payments).
   - **PostgreSQL** is the system of record for Faro-owned application data (AI insights, customer priority, recommended actions, RM feedback).
3. **Backend Layered Architecture:**
   - **API (`app/api`)**: Handles HTTP requests/responses and routing.
   - **Services (`app/services`)**: Contains the core business logic and AI orchestration.
   - **Repositories (`app/repositories`)**: Abstracts SQLAlchemy and handles all database queries to PostgreSQL.
   - **Integrations (`app/integrations`)**: Dedicated modules (e.g., `frappe/client.py`, `frappe/customers.py`) for external API communication, keeping external data structures isolated from core logic.
4. **Frontend Feature-Based Architecture:**
   The React frontend follows a feature-driven structure (`src/features/`), where folders are only created as features are actually implemented (e.g., waiting to create `dashboard/` until work begins on it).
