
export const defaultRules = [
  {
    name: "Required Customer ID",
    type: "NOT_NULL",
    column: "customer_id",
  },
  {
    name: "Unique Customer ID",
    type: "UNIQUE",
    column: "customer_id",
  },
  {
    name: "Positive Salary",
    type: "GREATER_THAN",
    column: "salary",
    value: 0,
  },
];
