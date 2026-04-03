import { describe, it, expect } from 'vitest';
import { PythonASTVerifier } from '../type-verifiers/python-ast-verifier.js';
import { VerifierRegistry } from '../type-verifiers/verifier-registry.js';
import type { Claim, CodeLocation } from '../../types/claim.js';

function makeClaim(text: string, file = 'app.py'): Claim {
  return {
    id: 'test-1',
    text,
    source: 'comment',
    file,
    line: 1,
    confidence: 'high',
  };
}

const noLocations: CodeLocation[] = [];
const noFindings: any[] = [];

describe('PythonASTVerifier', () => {
  const verifier = new PythonASTVerifier();

  describe('canVerify', () => {
    it('should handle claims from .py files', () => {
      expect(verifier.canVerify(makeClaim('Routes require authentication', 'views.py'))).toBe(true);
    });

    it('should handle claims mentioning Python frameworks', () => {
      expect(verifier.canVerify(makeClaim('Flask-Login protects routes', 'README.md'))).toBe(true);
      expect(verifier.canVerify(makeClaim('Django auth is configured', 'docs.md'))).toBe(true);
      expect(verifier.canVerify(makeClaim('FastAPI with OAuth2', 'docs.md'))).toBe(true);
      expect(verifier.canVerify(makeClaim('Pydantic validates input', 'docs.md'))).toBe(true);
    });

    it('should not handle JS-only claims from non-Python files', () => {
      expect(verifier.canVerify(makeClaim('Express middleware checks JWT', 'server.ts'))).toBe(false);
      expect(verifier.canVerify(makeClaim('Zod validates input', 'api.ts'))).toBe(false);
    });
  });

  describe('authentication detection', () => {
    it('should detect Flask-Login with high confidence', () => {
      const sourceCode = new Map([
        ['app.py', `
from flask_login import login_required, login_user

@login_required
def dashboard():
    return render_template('dashboard.html')
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Routes are protected with Flask-Login'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
      expect(evidence.explanation).toContain('flask_login');
    });

    it('should detect Django auth with high confidence', () => {
      const sourceCode = new Map([
        ['views.py', `
from django.contrib.auth.decorators import login_required, permission_required
from django.contrib.auth import authenticate, login

@login_required
def profile(request):
    return render(request, 'profile.html')

def do_login(request):
    user = authenticate(username=request.POST['user'], password=request.POST['pw'])
    login(request, user)
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Django authentication is configured'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(3);
      expect(evidence.explanation).toContain('django');
    });

    it('should detect FastAPI Depends pattern', () => {
      const sourceCode = new Map([
        ['main.py', `
from fastapi import FastAPI, Depends
from fastapi.security import OAuth2PasswordBearer

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

@app.get("/users/me")
async def read_users_me(token: str = Depends(oauth2_scheme)):
    return {"token": token}
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('FastAPI routes use OAuth2 authentication'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
    });

    it('should detect Django mixin-based auth', () => {
      const sourceCode = new Map([
        ['views.py', `
from django.contrib.auth.mixins import LoginRequiredMixin
from django.views import View

class DashboardView(LoginRequiredMixin, View):
    def get(self, request):
        return render(request, 'dashboard.html')
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Views require authentication'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.some(f => f.description.includes('LoginRequiredMixin'))).toBe(true);
    });
  });

  describe('encryption/hashing detection', () => {
    it('should detect cryptography.fernet with high confidence', () => {
      const sourceCode = new Map([
        ['crypto_utils.py', `
from cryptography.fernet import Fernet

key = Fernet.generate_key()
cipher = Fernet(key)
encrypted = cipher.encrypt(b"secret data")
decrypted = cipher.decrypt(encrypted)
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Data is encrypted with Fernet'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
      expect(evidence.explanation).toContain('cryptography.fernet');
    });

    it('should detect hashlib usage', () => {
      const sourceCode = new Map([
        ['utils.py', `
import hashlib

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Passwords are hashed with SHA-256'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(1);
    });

    it('should detect bcrypt usage', () => {
      const sourceCode = new Map([
        ['auth.py', `
import bcrypt

hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt())
bcrypt.checkpw(password.encode(), hashed)
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Passwords hashed with bcrypt'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('validation detection', () => {
    it('should detect Pydantic BaseModel with high confidence', () => {
      const sourceCode = new Map([
        ['models.py', `
from pydantic import BaseModel, Field

class UserInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(pattern=r'^[\\w.-]+@[\\w.-]+\\.\\w+$')
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Input is validated with Pydantic schemas'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
      expect(evidence.explanation).toContain('pydantic');
    });

    it('should detect marshmallow Schema', () => {
      const sourceCode = new Map([
        ['schemas.py', `
from marshmallow import Schema, fields, validate

class UserSchema(Schema):
    name = fields.String(required=True)
    email = fields.Email(required=True)
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Request data validated with marshmallow'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
    });

    it('should detect WTForms/Flask-WTF', () => {
      const sourceCode = new Map([
        ['forms.py', `
from flask_wtf import FlaskForm
from wtforms import StringField, validators

class LoginForm(FlaskForm):
    username = StringField('Username', [validators.DataRequired()])
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Forms use WTForms validation'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('edge cases', () => {
    it('should handle invalid Python gracefully', () => {
      const sourceCode = new Map([
        ['broken.py', `
def this is not valid python {{{
  blah blah
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Authentication is configured'),
        noLocations, noFindings, sourceCode,
      );

      // Should not crash, returns low confidence
      expect(evidence.confidence).toBe('low');
    });

    it('should only analyze .py files', () => {
      const sourceCode = new Map([
        ['app.ts', `
import { authenticate } from './auth';
`],
        ['app.py', `
from flask_login import login_required
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Authentication is used'),
        noLocations, noFindings, sourceCode,
      );

      // Should only find the Python import, not the TS one
      expect(evidence.supporting.every(f => f.file.endsWith('.py'))).toBe(true);
    });

    it('should return low confidence when no Python files exist', () => {
      const sourceCode = new Map([
        ['app.ts', `console.log('hello');`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Flask-Login is configured'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('low');
      expect(evidence.explanation).toContain('No Python files');
    });

    it('should return low confidence when no patterns match', () => {
      const sourceCode = new Map([
        ['utils.py', `
def add(a, b):
    return a + b
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Authentication is configured'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('low');
      expect(evidence.explanation).toContain('No Python authentication patterns');
    });

    it('should detect wildcard imports', () => {
      const sourceCode = new Map([
        ['views.py', `
from flask_login import *

@login_required
def secret():
    pass
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Routes require login'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('registry integration', () => {
    it('should be registered in VerifierRegistry', () => {
      const registry = new VerifierRegistry();
      const claim = makeClaim('Flask-Login protects routes', 'views.py');
      const verifier = registry.findVerifier(claim);
      expect(verifier).toBeInstanceOf(PythonASTVerifier);
    });

    it('should route Python auth claims to PythonASTVerifier', async () => {
      const registry = new VerifierRegistry();
      const sourceCode = new Map([
        ['views.py', `
from flask_login import login_required

@login_required
def dashboard():
    pass
`],
      ]);

      const evidence = await registry.getTypeSpecificEvidence(
        makeClaim('Flask authentication protects all routes', 'views.py'),
        noLocations, noFindings, sourceCode,
      );

      expect(evidence).not.toBeNull();
      expect(evidence!.confidence).toBe('high');
    });

    it('should not intercept JS auth claims', () => {
      const registry = new VerifierRegistry();
      const claim = makeClaim('Express middleware requires JWT', 'server.ts');
      const verifier = registry.findVerifier(claim);
      // Should route to AuthVerifier, not PythonASTVerifier
      expect(verifier).not.toBeInstanceOf(PythonASTVerifier);
    });
  });
});
