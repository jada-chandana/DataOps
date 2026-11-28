
import { parse } from "csv-parse/sync";
import { validateDataset } from "../services/validationService.js";
import { executeDataQualityRules } from "../services/dataQuality/ruleEngine.js";
import { defaultRules } from "../services/dataQuality/defaultRules.js";
export function validateCSV(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a CSV file using the 'file' field.",
      });
    }

    const filename = req.file.originalname || "";

    if (!filename.toLowerCase().endsWith(".csv")) {
      return res.status(400).json({
        success: false,
        message: "Only CSV files are supported.",
      });
    }

    const content = req.file.buffer.toString("utf8");

    if (!content.trim()) {
      return res.status(400).json({
        success: false,
        message: "The uploaded CSV file is empty.",
      });
    }

    const rows = parse(content, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      relax_quotes: false,
      trim: false,
    });

    if (rows.length < 1 || rows[0].length === 0) {
      return res.status(400).json({
        success: false,
        message: "The CSV must contain a header row.",
      });
    }

    const headers = rows[0].map((header) =>
      String(header).trim()
    );

    const dataRows = rows.slice(1);

    if (headers.some((header) => !header)) {
      return res.status(400).json({
        success: false,
        message: "The CSV contains an empty column name.",
      });
    }

    const malformedRows = [];

    dataRows.forEach((row, index) => {
      if (row.length !== headers.length) {
        malformedRows.push({
          rowNumber: index + 2,
          expectedColumns: headers.length,
          actualColumns: row.length,
          values: row,
        });
      }
    });

    if (malformedRows.length > 0) {
      return res.status(422).json({
        success: false,
        message:
          "CSV contains malformed rows. Please correct the column count and upload again.",
        fileName: filename,
        malformedRowCount: malformedRows.length,
        malformedRows,
      });
    }

    const normalizedHeaders = headers.map((header) =>
      header.toLowerCase()
    );

    const duplicateHeaders = [
      ...new Set(
        normalizedHeaders.filter(
          (header, index) =>
            normalizedHeaders.indexOf(header) !== index
        )
      ),
    ];

    if (duplicateHeaders.length > 0) {
      return res.status(422).json({
        success: false,
        message: "CSV contains duplicate column names.",
        fileName: filename,
        duplicateHeaders,
      });
    }

  const result = validateDataset(headers, dataRows);

let customRules = null;

if (req.body?.rules) {
  try {
    const rulesInput = String(req.body.rules)
  .replace(/^\uFEFF/, "")
  .trim();

customRules = JSON.parse(rulesInput);
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid rules JSON format.",
    });
  }

  if (!Array.isArray(customRules)) {
    return res.status(400).json({
      success: false,
      message: "Rules must be an array.",
    });
  }
}

const rulesToExecute =
  customRules ??
  defaultRules.filter((rule) =>
    headers.some(
      (header) =>
        header.trim().toLowerCase() ===
        rule.column.toLowerCase()
    )
  );

const dataQuality = executeDataQualityRules(
  headers,
  dataRows,
  rulesToExecute
);

return res.status(200).json({
  ...result,
  dataQuality,
  fileName: filename,
});
  } catch (error) {
    console.error("CSV validation error:", error.message);

    return res.status(400).json({
      success: false,
      message:
        "Could not parse the CSV file. Check its format and try again.",
    });
  }
}

export function getRuleTypes(req, res) {
  return res.status(200).json({
    success: true,
    totalTypes: 6,
    ruleTypes: [
      {
        type: "NOT_NULL",
        description: "Checks that values are not empty.",
      },
      {
        type: "UNIQUE",
        description: "Checks for duplicate values.",
      },
      {
        type: "GREATER_THAN",
        description: "Checks whether numeric values exceed a limit.",
      },
      {
        type: "BETWEEN",
        description: "Checks whether numeric values are within a range.",
      },
      {
        type: "EMAIL",
        description: "Checks email format.",
      },
      {
        type: "REGEX",
        description: "Validates values against a regular expression.",
      },
    ],
  });
}