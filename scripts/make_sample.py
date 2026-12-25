
from pathlib import Path
import pandas as pd

samples = {
    "Billing": [
        ("Refund request", "I was charged twice for my subscription."),
        ("Payment issue", "My payment was deducted but the order failed."),
        ("Invoice request", "Please send me the invoice for my payment.")
    ],

    "IT Support": [
        ("Laptop not working", "My laptop is not starting."),
        ("Software installation", "I need help installing the software."),
        ("Network issue", "I cannot connect to the office network.")
    ],

    "Sales": [
        ("Product pricing", "Please share the price of your enterprise plan."),
        ("Product enquiry", "I want to know more about your product."),
        ("Purchase enquiry", "I would like to purchase your service.")
    ],

    "Account Support": [
        ("Password reset", "I forgot my password and cannot log in."),
        ("Account locked", "My account has been locked."),
        ("Profile update", "I need to update my account details.")
    ],

    "Technical Support": [
        ("Application error", "The application crashes when I open it."),
        ("Login error", "I receive an error when accessing the application."),
        ("Performance issue", "The application is running very slowly.")
    ],

    "Customer Service": [
        ("Service feedback", "I am unhappy with the service."),
        ("General question", "I need information about your service."),
        ("Complaint", "I want to raise a complaint about my experience.")
    ]
}

rows = []

for queue, tickets in samples.items():

    for i in range(200):

        subject, body = tickets[i % len(tickets)]

        rows.append({
            "text": f"{subject}. {body}",
            "label": queue
        })

df = pd.DataFrame(rows)

Path("data").mkdir(exist_ok=True)

df.to_csv(
    "data/sample_tickets.csv",
    index=False
)

print("Sample dataset created")
print("Total tickets:", len(df))
print("\nQueue distribution:")
print(df["label"].value_counts())
