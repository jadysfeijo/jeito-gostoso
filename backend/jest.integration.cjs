// Integration tests: backend/integration/*.int.spec.ts against a local Supabase (see .github/workflows/integration-ci.yml).
// Unit tests stay in `npm test`.
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/integration'],
  testMatch: ['**/*.int.spec.ts'],
  testTimeout: 30000,
  maxWorkers: 1,
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: { module: 'commonjs', target: 'ES2022', esModuleInterop: true, strictNullChecks: true, noImplicitAny: false, skipLibCheck: true, types: ['node', 'jest'] } }],
  },
};
