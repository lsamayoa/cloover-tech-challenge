# GreenQuote

Terms for the residential solar pre-qualification flow.

## Language

**User**:
A registered account holder who owns **Quotes**. Their identity and role determine access to saved quotes.
_Avoid_: Applicant, customer

**Admin**:
A **User** with permission to view every **Quote** and filter the full quote list. Admin visibility does not change Quote ownership.
_Avoid_: Quote owner

**Quote Contact**:
The name and email supplied for a **Quote**. These details may differ from the owning **User** and are preserved as entered when the quote is created.
_Avoid_: User, account owner

**Quote**:
An immutable record of a solar financing pre-qualification request and its calculated result, owned by one **User**.
_Avoid_: Application, approval

**Offer**:
One installment option within a **Quote**, defined by its term, APR, principal, and monthly payment.
_Avoid_: Loan, approval

**Amortization Schedule**:
The month-by-month breakdown of a saved **Offer**, showing each payment's principal, interest, and remaining balance. The final payment clears the balance.
_Avoid_: New offer, repayment agreement
