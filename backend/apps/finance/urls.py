from .installments import InstallmentsView, InstallmentUpdateView, InstallmentPayView
from django.urls import path

from . import debts, views
from .savings import SavingsMovementsView, SavingsView
from .recurrences import RecurrenceConfirmView, RecurrencePauseView, RecurrencesView

urlpatterns = [
    path("finance/installments", InstallmentsView.as_view()),
    path("finance/installments/update", InstallmentUpdateView.as_view()),
    path("finance/installments/pay", InstallmentPayView.as_view()),
    path("finance/state", views.FinanceStateView.as_view()),
    path("finance/accounts", views.AccountsView.as_view()),
    path("finance/accounts/<int:account_id>", views.AccountDetailView.as_view()),
    path("finance/categories", views.CategoriesView.as_view()),
    path("finance/budgets", views.BudgetsView.as_view()),
    path("finance/debts", debts.DebtsView.as_view()),
    path("finance/debts/settlements", debts.DebtSettlementsView.as_view()),
    path("finance/savings", SavingsView.as_view()),
    path("finance/savings/movements", SavingsMovementsView.as_view()),
    path("finance/recurrences", RecurrencesView.as_view()),
    path("finance/recurrences/pause", RecurrencePauseView.as_view()),
    path("finance/recurrences/confirm", RecurrenceConfirmView.as_view()),
    path("finance/transactions", views.TransactionsView.as_view()),
    path("finance/transactions/delete", views.TransactionDeleteView.as_view()),
    path("finance/transactions/update", views.TransactionUpdateView.as_view()),
]
