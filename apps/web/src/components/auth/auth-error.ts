const APP_ERRORS = new Set([
  "access_denied",
  "client_disabled",
  "invalid_client",
  "invalid_redirect",
  "invalid_request",
  "unauthorized_client",
  "unsupported_prompt_select_account",
  "unsupported_response_type",
]);

const ERROR_CODE = /^[\w-]{1,64}$/u;

/**
 * What `/auth/error` says for the `error` better-auth sent the person there with: whether an app's
 * request to connect was refused or a sign-in failed, and the code to quote. The code is the one
 * part of the URL shown, and only when it reads as a code: anyone can write a link here, so its
 * `error_description` never reaches the page.
 */
export const authErrorOf = (error: string | undefined) => {
  if (error !== undefined && APP_ERRORS.has(error)) {
    return { code: error, from: "app" as const };
  }

  return {
    code: error !== undefined && ERROR_CODE.test(error) ? error : null,
    from: "sign-in" as const,
  };
};
