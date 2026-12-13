import type { ContractReport } from '../api/types';

/** The report of `check` (the CLI's OpenAPI check) from its output, or null when the output is not one. */
export function parseReport(stdout: string): ContractReport | null {
  try {
    const value = JSON.parse(stdout) as Partial<ContractReport>;
    return Array.isArray(value.missing) && Array.isArray(value.differences) ? (value as ContractReport) : null;
  } catch {
    return null;
  }
}
