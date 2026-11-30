export const euro = (cents: number) => new Intl.NumberFormat("en-DE", { style: "currency", currency: "EUR" }).format(cents / 100);
export const date = (value: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(value);
