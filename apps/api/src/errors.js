export class ApiError extends Error {
    constructor(statusCode, code) { super(code); this.statusCode = statusCode; this.code = code; }
}
export function fail(status, code) { throw new ApiError(status, code); }
