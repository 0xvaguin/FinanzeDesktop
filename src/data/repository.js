export class RepositoryError extends Error {
    code;
    fieldErrors;
    constructor(code, message, fieldErrors) {
        super(message);
        this.code = code;
        this.fieldErrors = fieldErrors;
        this.name = 'RepositoryError';
    }
}
