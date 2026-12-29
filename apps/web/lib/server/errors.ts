/** A problem whose message is safe to show to the person using the app. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = "error",
  ) {
    super(message);
  }
}
