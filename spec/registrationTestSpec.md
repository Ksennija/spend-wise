# Test Case: Successful user registration with valid email and password

**Preconditions:**

- User is on the registration page
- No existing account is associated with the email being used

**Test Data:**

- Email: valid, unused email address (e.g. `newuser@example.com`)
- Password: valid password meeting system requirements

**Steps:**

1. Navigate to the registration page
2. Enter a valid, unused email address
3. Enter a valid password
4. Submit the registration form

**Expected Result:**

- The user is taken to the sign-in page, and a line above the form says "Account created. Sign in to continue."
- The registration page itself shows no message of its own after the account is created
- Signing in with the new account removes that line

**Priority:** High
**Type:** Positive / Functional

---

# Test Case 2: The password rule is shown before the user types

**Preconditions:**

- User is on the registration page

**Test Data:**

- None

**Steps:**

1. Look at the password field

**Expected Result:**

- The text "At least 8 characters" is shown under the field, before anything is typed
- The field is tied to that text (`aria-describedby`), so a screen reader reads the rule with the field

**Priority:** Medium
**Type:** Positive / Accessibility

---

# Test Case 3: A rejected email or password says what to fix

**Preconditions:**

- User is on the registration page

**Test Data:**

- A password shorter than 8 characters, and an email the server rejects as invalid

**Steps:**

1. Submit the form with the short password
2. Submit the form with the email the server rejects

**Expected Result:**

- The short password shows the alert "Use a password of at least 8 characters."
- The rejected email shows the alert "Enter a valid email address."
- An email that is already registered still shows the server's message, "Email already registered"
- No account is created in any of these cases, and the user stays on the registration page

**Priority:** Medium
**Type:** Negative / Functional
