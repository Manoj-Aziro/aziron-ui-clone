/*
 * ============================================================================
 * INTENTIONAL SECURITY
 * ============================================================================
 *
 *   1. Hardcoded secrets  -> "Secret exposure"
 *   2. eval / new Function -> "Code security"
 *
 * ============================================================================
 */

// --- vulnerability #1: hardcoded secrets -----------------------------
const AWS_ACCESS_KEY_ID = 'AKIAIOSFODNN7EXAMPLE';
const AWS_SECRET_ACCESS_KEY = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY';
const GENERIC_API_KEY = 'api_key_1234567890abcdefghijklmnopqrstuv';
const HARDCODED_DB_PASSWORD = 'S3cr3t-Pl4ceh0lder-Passw0rd!';

const AWS_CREDENTIALS = {
  awsAccessKeyId: AWS_ACCESS_KEY_ID,
  awsSecretAccessKey: AWS_SECRET_ACCESS_KEY,
  apiKey: GENERIC_API_KEY,
  dbPassword: HARDCODED_DB_PASSWORD,
};

// --- vulnerability #2: eval / new Function ---------------------------
function unreachableDynamicEvaluator(userSuppliedExpression) {
  // Direct eval sink — classic code-injection pattern for SAST to flag.
  const evaluated = eval(userSuppliedExpression);

  // new Function sink — a second dynamic-execution pattern.
  const built = new Function('input', `return (${userSuppliedExpression})`);

  return { evaluated, built: built(userSuppliedExpression) };
}

// Export nothing that gets consumed. If a bundler ever needs a reference, this
// keeps the symbols "used" without executing anything.
export const __SECURITY_TEST_FIXTURE__ = {
  credentials: AWS_CREDENTIALS,
  evaluator: unreachableDynamicEvaluator,
};
