
const SUPPORTED_RULES = new Set([
  "NOT_NULL",
  "UNIQUE",
  "GREATER_THAN",
  "BETWEEN",
  "EMAIL",
  "REGEX",
]);

function isMissing(value) {
  return (
    value === null ||
    value === undefined ||
    String(value).trim() === ""
  );
}

function parseNumericValue(value) {
  if (isMissing(value)) return NaN;

  const number = Number(
    String(value).replace(/,/g, "").trim()
  );

  return Number.isFinite(number) ? number : NaN;
}

function validateRuleDefinition(rule) {
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
    return "Rule must be an object.";
  }

  if (
    typeof rule.name !== "string" ||
    !rule.name.trim()
  ) {
    return "Rule name is required.";
  }

  if (
    typeof rule.column !== "string" ||
    !rule.column.trim()
  ) {
    return "Rule column is required.";
  }

  if (!SUPPORTED_RULES.has(rule.type)) {
    return `Unsupported rule type: ${rule.type}`;
  }

  if (rule.type === "GREATER_THAN") {
    if (
      rule.value === undefined ||
      !Number.isFinite(Number(rule.value))
    ) {
      return "GREATER_THAN requires a valid numeric value.";
    }
  }

  if (rule.type === "BETWEEN") {
    const min = Number(rule.min);
    const max = Number(rule.max);

    if (
      rule.min === undefined ||
      rule.max === undefined ||
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      min > max
    ) {
      return "BETWEEN requires valid limits where min is not greater than max.";
    }
  }

  if (rule.type === "REGEX") {
    if (
      typeof rule.pattern !== "string" ||
      !rule.pattern
    ) {
      return "REGEX requires a pattern.";
    }

    try {
      new RegExp(rule.pattern);
    } catch {
      return "Invalid REGEX pattern.";
    }
  }

  return null;
}

function validateRule(rule, value) {
  switch (rule.type) {
    case "NOT_NULL":
      return !isMissing(value);

    case "UNIQUE":
      return true;

    case "GREATER_THAN": {
      const number = parseNumericValue(value);

      return (
        Number.isFinite(number) &&
        number > Number(rule.value)
      );
    }

    case "BETWEEN": {
      const number = parseNumericValue(value);

      return (
        Number.isFinite(number) &&
        number >= Number(rule.min) &&
        number <= Number(rule.max)
      );
    }

    case "EMAIL":
      return (
        !isMissing(value) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
          String(value).trim()
        )
      );

    case "REGEX":
      return (
        !isMissing(value) &&
        new RegExp(rule.pattern).test(String(value))
      );

    default:
      return false;
  }
}

export function executeDataQualityRules(
  headers,
  records,
  rules = []
) {
  if (!Array.isArray(headers) || !Array.isArray(records)) {
    throw new TypeError("Headers and records must be arrays.");
  }

  if (!Array.isArray(rules)) {
    throw new TypeError("Rules must be an array.");
  }

  const results = [];

  for (const rule of rules) {
    const definitionError = validateRuleDefinition(rule);

    if (definitionError) {
      results.push({
        ruleName: rule?.name || "Unnamed rule",
        ruleType: rule?.type || "UNKNOWN",
        column: rule?.column || null,
        status: "ERROR",
        message: definitionError,
        failedCount: 0,
        failedRows: [],
      });

      continue;
    }

    const columnIndex = headers.findIndex(
      (header) =>
        String(header).trim().toLowerCase() ===
        rule.column.trim().toLowerCase()
    );

    if (columnIndex === -1) {
      results.push({
        ruleName: rule.name,
        ruleType: rule.type,
        column: rule.column,
        status: "ERROR",
        message: "Column not found.",
        failedCount: 0,
        failedRows: [],
      });

      continue;
    }

    const failedRows = [];

    if (rule.type === "UNIQUE") {
      const seen = new Set();

      records.forEach((row, index) => {
        const value = row[columnIndex];

        if (isMissing(value)) return;

        const normalizedValue = String(value).trim();

        if (seen.has(normalizedValue)) {
          failedRows.push({
            rowNumber: index + 2,
            actualValue: value,
            expected: "Unique value",
          });
        } else {
          seen.add(normalizedValue);
        }
      });
    } else {
      records.forEach((row, index) => {
        const value = row[columnIndex];

        if (!validateRule(rule, value)) {
          failedRows.push({
            rowNumber: index + 2,
            actualValue: value,
            expected: rule,
          });
        }
      });
    }

    results.push({
      ruleName: rule.name,
      ruleType: rule.type,
      column: rule.column,
      status: failedRows.length === 0 ? "PASS" : "FAIL",
      totalRows: records.length,
      failedCount: failedRows.length,
      failedRows,
    });
  }

  return {
    totalRules: results.length,
    passedRules: results.filter(
      (rule) => rule.status === "PASS"
    ).length,
    failedRules: results.filter(
      (rule) => rule.status === "FAIL"
    ).length,
    errorRules: results.filter(
      (rule) => rule.status === "ERROR"
    ).length,
    results,
  };
}
