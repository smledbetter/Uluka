/**
 * Python framework-specific security patterns for AST-based detection.
 * Each pattern set defines modules, decorators, calls, and base classes
 * that indicate a particular security mechanism is in use.
 */

export interface PatternSet {
  modules: string[];
  decorators: string[];
  calls: string[];
  baseClasses: string[];
}

// --- Authentication patterns ---

export const PYTHON_AUTH_PATTERNS: PatternSet = {
  modules: [
    'flask_login',
    'django.contrib.auth',
    'django.contrib.auth.decorators',
    'django.contrib.auth.mixins',
    'fastapi.security',
    'fastapi',
  ],
  decorators: [
    'login_required',
    'permission_required',
    'user_passes_test',
  ],
  calls: [
    'login_user',
    'logout_user',
    'authenticate',
    'login',
    'Depends',
    'HTTPBearer',
    'OAuth2PasswordBearer',
    'OAuth2PasswordRequestForm',
  ],
  baseClasses: [
    'LoginRequiredMixin',
    'PermissionRequiredMixin',
    'UserPassesTestMixin',
  ],
};

// --- Cryptography patterns ---

export const PYTHON_CRYPTO_PATTERNS: PatternSet = {
  modules: [
    'cryptography',
    'cryptography.fernet',
    'cryptography.hazmat',
    'cryptography.hazmat.primitives',
    'cryptography.hazmat.primitives.ciphers',
    'cryptography.hazmat.primitives.hashes',
    'cryptography.hazmat.primitives.kdf.pbkdf2',
    'Crypto.Cipher',
    'Crypto.Protocol.KDF',
    'Cryptodome.Cipher',
    'hashlib',
    'bcrypt',
  ],
  decorators: [],
  calls: [
    'Fernet',
    'encrypt',
    'decrypt',
    'AES.new',
    'PBKDF2',
    'sha256',
    'sha512',
    'pbkdf2_hmac',
    'hashpw',
    'gensalt',
    'checkpw',
    'hashlib.sha256',
    'hashlib.sha512',
    'hashlib.pbkdf2_hmac',
    'bcrypt.hashpw',
    'bcrypt.gensalt',
    'bcrypt.checkpw',
  ],
  baseClasses: [],
};

// --- Input validation patterns ---

export const PYTHON_VALIDATION_PATTERNS: PatternSet = {
  modules: [
    'pydantic',
    'marshmallow',
    'wtforms',
    'flask_wtf',
  ],
  decorators: [
    'validator',
    'field_validator',
    'validates',
    'validates_schema',
  ],
  calls: [
    'Field',
    'field_validator',
    'validator',
    'fields.String',
    'fields.Integer',
    'fields.Email',
    'fields.Boolean',
    'fields.Float',
    'fields.List',
    'fields.Nested',
    'validate',
    'StringField',
    'IntegerField',
    'FloatField',
    'BooleanField',
    'SelectField',
    'validators.DataRequired',
    'validators.Length',
    'validators.Email',
    'validators.NumberRange',
  ],
  baseClasses: [
    'BaseModel',
    'Schema',
    'FlaskForm',
    'Form',
  ],
};
