export const quickstart = {
  "JavaScript": "import { checkout } from \"railorpay\";\nconst url = await checkout(\"100.00\");\nconsole.log(url);",
  "Python": "import railorpay\nurl = railorpay.checkout(\"100.00\")\nprint(url)"
} as const;
