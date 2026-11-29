// How the fixed categories are named on screen in Portuguese. The category name
// itself (English, as in household-webapp's cashflow_categories.csv) is the
// identifier stored with every movement and written to the exported file, so it
// never changes; only what the person reads does.
export const categoryNamesPt: Readonly<Record<string, string>> = {
  Restaurant: 'Restaurante',
  Mortgage: 'Crédito habitação',
  Insurance: 'Seguros',
  Security: 'Segurança',
  Water: 'Água',
  Electricity: 'Eletricidade',
  Groceries: 'Supermercado',
  Health: 'Saúde',
  Telecom: 'Telecomunicações',
  Investments: 'Investimentos',
  Objectives: 'Objetivos',
  Savings: 'Poupança',
  Leisure: 'Lazer',
  'Bank Fees': 'Comissões bancárias',
  Transportation: 'Transportes',
  Education: 'Educação',
  Gifts: 'Presentes',
  Miscellaneous: 'Diversos',
  Salary: 'Salário',
  Interest: 'Juros',
  Bonus: 'Bónus',
  'Meal Allowance': 'Subsídio de refeição',
  Gift: 'Presente',
  Others: 'Outros',
};

// The same for the budget groups. A group name is the identifier the server sends
// (budget_groups.csv); a name without a translation, such as a group the household
// added, is shown as it is.
export const groupNamesPt: Readonly<Record<string, string>> = {
  Essential: 'Essencial',
  Investment: 'Investimento',
  'Goals & Savings': 'Objetivos e poupança',
  Fun: 'Lazer',
};
