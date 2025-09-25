# Security Configuration Options

Due to security concerns with some ESLint plugins, we provide multiple configuration options:

## Default Configuration (with eslint-config-prettier)
- Uses `eslint-config-prettier` version `^9.1.0` (updated from potentially vulnerable versions)
- Run with: `npm run lint`

## Security-Focused Configuration (without eslint-config-prettier)
- Uses `.eslintrc.safe.js` which implements formatting rules manually
- Completely avoids the `eslint-config-prettier` dependency
- Run with: `npm run lint:safe`

## Removing eslint-config-prettier Entirely

If you want to completely remove `eslint-config-prettier` from the project:

1. **Remove from package.json:**
   ```bash
   npm uninstall eslint-config-prettier
   ```

2. **Update the default ESLint config:**
   ```bash
   mv .eslintrc.safe.js .eslintrc.js
   ```

3. **Update package.json scripts:**
   Replace `"lint"` script to use the safe configuration by default.

## Alternative: Using Standard ESLint Rules Only

For maximum security, you can also use a minimal ESLint configuration:

```javascript
// .eslintrc.minimal.js
module.exports = {
  root: true,
  extends: [
    'eslint:recommended',
    '@typescript-eslint/recommended'
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: './tsconfig.json',
  },
  plugins: ['@typescript-eslint'],
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unsafe-any': 'error',
  }
};
```

## Vulnerability Monitoring

- Always run `npm audit` before installing dependencies
- Use `npm audit fix` to automatically fix known vulnerabilities
- Consider using tools like Snyk or GitHub's Dependabot for continuous monitoring
- Regularly update dependencies to their latest secure versions

## Safe Dependency Versions

Current safe versions (as of configuration):
- `eslint-config-prettier`: `^9.1.0` (avoid ^10.1.8 and later if vulnerable)
- All other dependencies are at their latest stable versions

## Reporting Security Issues

If you discover security vulnerabilities, please:
1. Do NOT create public issues
2. Contact the maintainers privately
3. Allow time for fixes before public disclosure
