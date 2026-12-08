// Trusted harness config, copied into the target backend by integration-ci.yml.
// Only *.int.spec.ts under backend/integration run here; unit tests stay in npm test.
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
