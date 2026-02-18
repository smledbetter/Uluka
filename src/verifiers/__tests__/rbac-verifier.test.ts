import { describe, it, expect } from 'vitest';
import { RBACVerifier } from '../type-verifiers/rbac-verifier.js';
import type { Claim, CodeLocation } from '../../types/claim.js';

function makeClaim(text: string, file = 'src/test.ts'): Claim {
  return {
    id: 'test-1',
    text,
    source: 'comment',
    file,
    line: 1,
    confidence: 'high',
  };
}

describe('RBACVerifier', () => {
  const verifier = new RBACVerifier();
  const emptyLocations: CodeLocation[] = [];
  const noFindings: any[] = [];

  describe('canVerify', () => {
    it('should handle claims containing "role"', () => {
      expect(verifier.canVerify(makeClaim('Users are assigned a role on signup'))).toBe(true);
    });

    it('should handle claims containing "rbac"', () => {
      expect(verifier.canVerify(makeClaim('We implement RBAC for resource access'))).toBe(true);
    });

    it('should handle claims containing "permission"', () => {
      expect(verifier.canVerify(makeClaim('Endpoints require valid permissions'))).toBe(true);
    });

    it('should handle claims containing "authorize"', () => {
      expect(verifier.canVerify(makeClaim('All requests are authorized before processing'))).toBe(true);
    });

    it('should handle claims containing "access control"', () => {
      expect(verifier.canVerify(makeClaim('We enforce access control on every route'))).toBe(true);
    });

    it('should not handle unrelated claims', () => {
      expect(verifier.canVerify(makeClaim('Data is encrypted with AES-256'))).toBe(false);
      expect(verifier.canVerify(makeClaim('Passwords are hashed with bcrypt'))).toBe(false);
      expect(verifier.canVerify(makeClaim('All inputs are validated with Zod'))).toBe(false);
    });
  });

  describe('linkEvidence — JS/TS patterns', () => {
    it('should detect Express requireRole middleware with high confidence', () => {
      const sourceCode = new Map([
        ['src/routes.ts', `
import { requireRole } from './middleware/rbac';

router.get('/admin', requireRole('admin'), adminHandler);
router.post('/reports', requireRole('editor'), reportHandler);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Admin routes are protected by role-based middleware'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
      expect(evidence.explanation).toMatch(/requireRole|role/i);
    });

    it('should detect authorize middleware with high confidence', () => {
      const sourceCode = new Map([
        ['src/routes.ts', `
import { authorize } from './auth/rbac';

router.delete('/posts/:id', authorize(['admin', 'editor']), deletePost);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Post deletion requires admin or editor role'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });

    it('should detect checkRole middleware with high confidence', () => {
      const sourceCode = new Map([
        ['src/api.ts', `
import { checkRole } from './middleware';

app.put('/settings', checkRole('manager'), updateSettings);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Settings endpoint requires manager role'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });

    it('should detect Fastify preHandler with role functions — medium confidence', () => {
      const sourceCode = new Map([
        ['src/plugin.ts', `
fastify.get('/dashboard', {
  preHandler: [requireRole],
}, dashboardHandler);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Dashboard is gated by role preHandler'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('medium');
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });

    it('should return low confidence when no RBAC patterns found', () => {
      const sourceCode = new Map([
        ['src/routes.ts', `
app.get('/data', (req, res) => {
  res.json({ data: [] });
});
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Routes are protected by role-based access control'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('low');
      expect(evidence.explanation).toMatch(/no rbac|not found|no.*pattern/i);
    });

    it('should return low confidence for vague access control claims', () => {
      const evidence = verifier.linkEvidence(
        makeClaim('We use access control'),
        emptyLocations, noFindings, new Map(),
      );

      expect(evidence.confidence).toBe('low');
    });

    it('should only analyze .ts/.js files for JS patterns — skip .py files', () => {
      const sourceCode = new Map([
        ['src/views.py', `
from django.contrib.auth.decorators import permission_required

@permission_required('can_edit')
def edit_post(request):
    pass
`],
        ['src/routes.ts', `
import { requireRole } from './rbac';
router.get('/edit', requireRole('editor'), editHandler);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Edit endpoint requires editor role'),
        emptyLocations, noFindings, sourceCode,
      );

      // Should detect JS patterns (high confidence from import + usage)
      expect(evidence.confidence).toBe('high');
    });
  });

  describe('linkEvidence — Python patterns', () => {
    it('should detect Django @permission_required decorator — high confidence', () => {
      const sourceCode = new Map([
        ['app/views.py', `
from django.contrib.auth.decorators import permission_required

@permission_required('polls.can_vote')
def vote(request):
    pass
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Django views require permission_required decorator'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
      expect(evidence.explanation).toMatch(/django|permission/i);
    });

    it('should detect Flask @roles_required decorator — medium confidence', () => {
      const sourceCode = new Map([
        ['app/views.py', `
from flask_principal import roles_required

@roles_required('admin')
def admin_panel():
    pass
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Flask admin panel uses roles_required decorator'),
        emptyLocations, noFindings, sourceCode,
      );

      // import + usage => high; usage only => medium
      expect(['high', 'medium']).toContain(evidence.confidence);
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });

    it('should only analyze .py files for Python patterns', () => {
      const sourceCode = new Map([
        ['src/rbac.ts', `
// requireRole is defined here
export function requireRole(role: string) { ... }
`],
      ]);

      // Python-only claim pointing to a .py file
      const claim = makeClaim('Django views protected by permission_required', 'app/views.py');

      const evidence = verifier.linkEvidence(
        claim,
        emptyLocations, noFindings, sourceCode,
      );

      // No .py files in sourceCode — should be low confidence
      expect(evidence.confidence).toBe('low');
    });
  });
});
