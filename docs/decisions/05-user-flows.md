# Shape the accessible user flows
Status: resolved

## Question

What is the simplest responsive, accessible flow for register/login, quote entry, quote result, personal quote history, and admin filtering? Which loading, empty, validation, and denied states must be visible, and what rough UI should the user react to before implementation is finalized?

## Answer

- Use **Mobile stack** at viewport widths of 700 px or less across registration, login, quote entry, result, personal history, and admin history. The quote form uses one column; offers and saved quotes become stacked cards.
- On wider screens, use **Split estimate** for register, login, new quote, and quote result. On the result, submitted inputs stay in the wider left column and the three offered terms stay in the narrower right column. Use **Compact review** for My quotes and Admin quotes.
- Add a top navigation. Guest pages link to Register and Login; signed-in pages link to New quote and My quotes, with Admin quotes available only for Admin accounts in the implementation. Indicate the current destination and keep navigation keyboard accessible.
- Keep loading, field validation, empty-list, and access-denied states visible in context. Denied result pages must not show offer details. The Admin search filters by owning User, not Quote Contact.

## Design evidence

![Selected desktop and mobile screens](user-flows.png)

- Seven layouts (A–G) were compared in a throwaway clickable prototype; G, shown above, combines Split estimate on desktop with the Mobile stack below 700 px. The prototype itself is not part of the submission.
- In the Split estimate result, the left panel displays the submitted quote inputs and the right panel compares all three offered terms. The columns use the same proportions as the other Split estimate screens.
