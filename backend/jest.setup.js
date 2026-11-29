// Runs before each test file. Registering and logging in hash a password at every test, and bcrypt
// at its production cost made the suite slow enough to hit the time limit of a test. The lowest
// cost bcrypt allows is plenty for tests. An explicit BCRYPT_ROUNDS from the developer wins.
process.env.BCRYPT_ROUNDS ??= '4';
