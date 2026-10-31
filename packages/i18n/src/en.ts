/**
 * English catalog: the source of truth for message keys.
 * Copy style: sentence case, plain words, no "please", no exclamation marks.
 * Interpolation: {name}.
 */
export const en = {
  "app.name": "AgriFleet OS",
  "app.tagline": "Manage Machines. Track Work. Grow Profit.",

  "lang.label": "Language",
  "lang.en": "English",
  "lang.hi": "हिंदी",

  // Auth screens
  "auth.signIn.title": "Sign in",
  "auth.signIn.subtitle": "Welcome back. Sign in to manage your machines.",
  "auth.signIn.submit": "Sign in",
  "auth.signIn.submitting": "Signing in…",
  "auth.signIn.noAccount": "New to AgriFleet?",
  "auth.signIn.toSignUp": "Create an account",
  "auth.signUp.title": "Create your account",
  "auth.signUp.subtitle": "Set up your fleet in a few minutes.",
  "auth.signUp.submit": "Create account",
  "auth.signUp.submitting": "Creating account…",
  "auth.signUp.haveAccount": "Already have an account?",
  "auth.signUp.toSignIn": "Sign in",
  "auth.signUp.checkEmail.title": "Check your email",
  "auth.signUp.checkEmail.body":
    "We sent a confirmation link to {email}. Open it on this device to finish signing up.",
  "auth.field.fullName": "Full name",
  "auth.field.fullName.placeholder": "Ramesh Kumar",
  "auth.field.email": "Email",
  "auth.field.email.placeholder": "you@example.com",
  "auth.field.password": "Password",
  "auth.field.password.hint": "At least 8 characters, with letters and numbers.",
  "auth.field.password.show": "Show password",
  "auth.field.password.hide": "Hide password",
  "auth.field.language": "App language",
  "auth.signOut": "Sign out",
  "auth.signingOut": "Signing out…",
  "auth.sessionExpired": "Your session ended. Sign in again.",

  // Auth errors (from Supabase Auth)
  "auth.error.invalidCredentials": "That email and password don't match. Try again.",
  "auth.error.emailTaken": "An account with this email already exists. Sign in instead.",
  "auth.error.weakPassword": "Choose a stronger password with letters and numbers.",
  "auth.error.rateLimited": "Too many attempts. Wait a minute and try again.",
  "auth.error.emailNotConfirmed": "Confirm your email first. Check your inbox for the link.",
  "auth.error.signupDisabled": "New sign-ups are closed right now.",
  "auth.error.callbackFailed": "That link is invalid or has expired. Sign in again.",

  // Home (until the dashboard ships in task 9)
  "home.greeting": "Namaste, {name}",
  "home.signedInAs": "Signed in as {email}",
  "home.noOrg.title": "Set up your business",
  "home.noOrg.body":
    "Create your organization to start adding machines, jobs and your team. This screen arrives in the next update.",
  "home.orgs.title": "Your organizations",
  "home.loadError": "Couldn't load your organizations. Refresh to try again.",

  // Onboarding (task 8)
  "onboarding.title": "Set up your business",
  "onboarding.subtitle": "Your team and customers will see this name.",
  "onboarding.submit": "Create business",
  "onboarding.submitting": "Creating business…",
  "org.field.name": "Business name",
  "org.field.name.placeholder": "Maan Balers",
  "org.field.state": "State",
  "org.state.HR": "Haryana",
  "org.state.PB": "Punjab",
  "org.state.other": "Other state",
  "org.field.district": "District (optional)",
  "org.field.district.placeholder": "Jind",
  "org.field.locale": "Default language for your team",
  "org.field.slug": "Web address (optional)",
  "org.field.slug.hint":
    "Leave blank to make it from the name. Lowercase letters, numbers and hyphens.",
  "org.slugPreview": "Your web address: /o/{slug}",
  "orgSwitcher.label": "Switch business",
  "orgSwitcher.create": "Create another business",
  "common.cancel": "Cancel",

  // Dashboard shell (task 9)
  "dashboard.today": "Today, {date}",
  "dashboard.yourRole": "Your role: {role}",
  "dashboard.empty.title": "Your fleet starts here",
  "dashboard.empty.body":
    "Machines, jobs, diesel and earnings will show here once those modules are added. Nothing appears until there is real data.",
  "dashboard.org.title": "Business details",
  "dashboard.org.state": "State",
  "dashboard.org.district": "District",
  "dashboard.org.currency": "Currency",
  "dashboard.org.timezone": "Time zone",
  "dashboard.org.created": "Created on",
  "dashboard.org.webAddress": "Web address",
  "dashboard.modules.title": "Coming to your dashboard",
  "comingSoon.title": "{module} is coming soon",
  "comingSoon.body":
    "This part of AgriFleet is being built. It will appear here as soon as it's ready.",
  "comingSoon.back": "Back to dashboard",
  "common.notSet": "Not set",
  "nav.openMenu": "Open menu",
  "nav.mainLabel": "Main navigation",

  // Generic
  "common.loading": "Loading…",
  "common.retry": "Try again",
  "common.or": "or",

  // Validation (packages/validation)
  "validation.auth.email.required": "Enter your email",
  "validation.auth.email.invalid": "Enter a valid email, like name@example.com",
  "validation.auth.password.required": "Enter your password",
  "validation.auth.password.tooShort": "Use at least 8 characters",
  "validation.auth.password.tooLong": "Use 72 characters or fewer",
  "validation.auth.password.weak": "Use both letters and numbers",
  "validation.auth.fullName.required": "Enter your name",
  "validation.auth.fullName.tooShort": "Enter at least 2 characters",
  "validation.auth.fullName.tooLong": "Use 120 characters or fewer",
  "validation.org.name.required": "Enter your business name",
  "validation.org.name.tooShort": "Enter at least 2 characters",
  "validation.org.name.tooLong": "Use 120 characters or fewer",
  "validation.org.slug.invalid": "Use 3–48 lowercase letters, numbers or hyphens",
  "validation.org.stateCode.invalid": "Use a two-letter state code, like HR or PB",
  "validation.org.district.tooLong": "Use 80 characters or fewer",
  "validation.org.locale.invalid": "Choose English or Hindi",

  // Data errors (packages/db)
  "errors.invalidInput": "Some details aren't valid. Check the form and try again.",
  "errors.forbidden": "You don't have access to do that. Sign in again if this looks wrong.",
  "errors.sessionExpired": "Your session ended. Sign in again.",
  "errors.slugTaken": "That web address is taken. Try another.",
  "errors.orgLimitReached": "You've reached the limit of 5 organizations.",
  "errors.network": "Can't reach the server. Check your internet and try again.",
  "errors.unknown": "Something went wrong. Try again.",

  // Roles (packages/domain)
  "roles.owner": "Owner",
  "roles.admin": "Admin",
  "roles.fleetManager": "Fleet manager",
  "roles.accountant": "Accountant",
  "roles.operator": "Operator",

  // Navigation (packages/domain)
  "nav.section.main": "Main",
  "nav.section.operations": "Operations",
  "nav.section.finance": "Money",
  "nav.section.organization": "Organization",
  "nav.dashboard": "Dashboard",
  "nav.jobs": "Jobs",
  "nav.machines": "Machines",
  "nav.fuel": "Diesel",
  "nav.maintenance": "Maintenance",
  "nav.customers": "Customers",
  "nav.operators": "Operators",
  "nav.finance": "Finance",
  "nav.reports": "Reports",
  "nav.members": "Team",
  "nav.settings": "Settings",
  "nav.more": "More",
  "nav.comingSoon": "Soon",
} as const;

export type MessageKey = keyof typeof en;
export type Catalog = Readonly<Record<MessageKey, string>>;
