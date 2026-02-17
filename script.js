const USERS_KEY = "nova_auth_users";
const SESSION_KEY = "nova_auth_session";
const THEME_KEY = "nova_auth_theme";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEmailValid = (email) => emailPattern.test(email.trim());

const getPasswordScore = (value) => {
	const checks = [
		value.length >= 8,
		/[A-Z]/.test(value),
		/[a-z]/.test(value),
		/\d/.test(value)
	];
	return checks.filter(Boolean).length;
};

const isStrongPassword = (value) => getPasswordScore(value) >= 3;

class AuthManager {
	constructor() {
		this.users = this.loadUsers();
	}

	loadUsers() {
		const stored = localStorage.getItem(USERS_KEY);
		if (!stored) {
			return [];
		}
		try {
			const parsed = JSON.parse(stored);
			return Array.isArray(parsed) ? parsed : [];
		} catch (error) {
			return [];
		}
	}

	saveUsers() {
		localStorage.setItem(USERS_KEY, JSON.stringify(this.users));
	}

	register(user) {
		const exists = this.users.some((item) => item.email === user.email);
		if (exists) {
			return { ok: false, message: "Email already registered." };
		}
		this.users.unshift(user);
		this.saveUsers();
		return { ok: true, message: "Account created. You can login now." };
	}

	login({ email, password, remember }) {
		const match = this.users.find((item) => item.email === email && item.password === password);
		if (!match) {
			return { ok: false, message: "Invalid credentials." };
		}
		const session = {
			email: match.email,
			name: match.name,
			loginAt: new Date().toISOString()
		};
		if (remember) {
			localStorage.setItem(SESSION_KEY, JSON.stringify(session));
		} else {
			sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
		}
		return { ok: true, message: "Login successful." };
	}

	getSession() {
		const stored = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
		if (!stored) {
			return null;
		}
		try {
			return JSON.parse(stored);
		} catch (error) {
			return null;
		}
	}

	logout() {
		localStorage.removeItem(SESSION_KEY);
		sessionStorage.removeItem(SESSION_KEY);
	}
}

class ThemeManager {
	constructor(toggle) {
		this.toggle = toggle;
	}

	init() {
		const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
		const stored = localStorage.getItem(THEME_KEY) || (prefersDark ? "dark" : "light");
		this.setTheme(stored);
		this.toggle?.addEventListener("click", () => {
			const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
			this.setTheme(next);
			localStorage.setItem(THEME_KEY, next);
		});
	}

	setTheme(mode) {
		document.documentElement.dataset.theme = mode;
		const label = this.toggle?.querySelector("span");
		if (label) {
			label.textContent = mode === "dark" ? "Dark" : "Light";
		}
	}
}

class UIController {
	constructor(auth) {
		this.auth = auth;
		this.forms = Array.from(document.querySelectorAll("[data-form]"));
		this.title = document.querySelector("[data-form-title]");
		this.subtitle = document.querySelector("[data-form-subtitle]");
	}

	init() {
		this.bindSwitches();
		this.bindPasswordToggles();
		this.bindValidation();
		this.bindSubmits();
	}

	bindSwitches() {
		document.querySelectorAll("[data-switch-to]").forEach((button) => {
			button.addEventListener("click", () => this.switchForm(button.dataset.switchTo));
		});
	}

	switchForm(target) {
		this.forms.forEach((form) => {
			form.classList.toggle("active", form.dataset.form === target);
		});
		document.querySelectorAll(".tab").forEach((tab) => {
			tab.classList.toggle("active", tab.dataset.switchTo === target);
		});
		const titles = {
			login: ["Login", "Access your dashboard in seconds."],
			signup: ["Sign Up", "Create an account to get started."],
			forgot: ["Forgot Password", "We will send a secure reset link."],
			reset: ["Reset Password", "Set a new password to continue."]
		};
		const [title, subtitle] = titles[target] || titles.login;
		if (this.title) this.title.textContent = title;
		if (this.subtitle) this.subtitle.textContent = subtitle;
	}

	bindPasswordToggles() {
		document.querySelectorAll("[data-toggle-password]").forEach((button) => {
			button.addEventListener("click", () => {
				const input = button.closest(".input-group")?.querySelector("input");
				if (!input) return;
				const isHidden = input.type === "password";
				input.type = isHidden ? "text" : "password";
				button.textContent = isHidden ? "Hide" : "Show";
			});
		});
	}

	bindValidation() {
		this.forms.forEach((form) => {
			form.querySelectorAll("input").forEach((input) => {
				input.addEventListener("input", () => this.validateField(input));
			});
		});
	}

	validateField(input) {
		const value = input.value.trim();
		const field = input.closest(".field");
		const error = field?.querySelector("[data-error]");
		let message = "";

		if (input.type === "email" && value && !isEmailValid(value)) {
			message = "Enter a valid email.";
		}
		if (input.name === "password" && value) {
			if (!isStrongPassword(value)) {
				message = "Use 8+ chars with upper, lower, and number.";
			}
			this.updateStrength(input, value);
		}
		if (input.name === "confirm") {
			const sibling = input.closest("form")?.querySelector("input[name=password]");
			if (sibling && value && value !== sibling.value.trim()) {
				message = "Passwords do not match.";
			}
		}

		if (error) {
			error.textContent = message;
		}
		if (field) {
			field.classList.toggle("invalid", Boolean(message));
		}
		return !message;
	}

	updateStrength(input, value) {
		const meter = input.closest(".field")?.querySelector("[data-strength]");
		if (!meter) return;
		const score = getPasswordScore(value);
		meter.dataset.score = String(score);
	}

	bindSubmits() {
		this.forms.forEach((form) => {
			form.addEventListener("submit", (event) => {
				event.preventDefault();
				this.handleSubmit(form);
			});
		});
	}

	handleSubmit(form) {
		const type = form.dataset.form;
		const message = form.querySelector("[data-form-message]");
		const inputs = Array.from(form.querySelectorAll("input"));
		const isValid = inputs.map((input) => this.validateField(input)).every(Boolean);

		if (!isValid) {
			if (message) message.textContent = "Please correct the highlighted fields.";
			return;
		}

		const data = Object.fromEntries(new FormData(form));

		if (type === "signup") {
			if (!data.terms) {
				if (message) message.textContent = "Please accept the terms.";
				return;
			}
			const result = this.auth.register({
				name: data.name,
				email: data.email,
				password: data.password
			});
			if (message) message.textContent = result.message;
			if (result.ok) {
				form.reset();
				this.switchForm("login");
			}
			return;
		}

		if (type === "login") {
			const result = this.auth.login({
				email: data.email,
				password: data.password,
				remember: Boolean(data.remember)
			});
			if (message) message.textContent = result.message;
			if (result.ok) {
				window.location.href = "dashboard.html";
			}
			return;
		}

		if (type === "forgot") {
			if (message) message.textContent = "Reset link sent. Check your email.";
			this.switchForm("reset");
			return;
		}

		if (type === "reset") {
			if (message) message.textContent = "Password updated. Login again.";
			this.switchForm("login");
		}
	}
}

const page = document.body.dataset.page;
const authManager = new AuthManager();

new ThemeManager(document.querySelector("[data-theme-toggle]")).init();

if (page === "auth") {
	new UIController(authManager).init();
}

if (page === "dashboard") {
	const session = authManager.getSession();
	if (!session) {
		window.location.href = "index.html";
	}
	const name = document.querySelector("[data-user-name]");
	if (name && session) {
		name.textContent = session.name || session.email;
	}
	document.querySelector("[data-logout]")?.addEventListener("click", () => {
		authManager.logout();
		window.location.href = "index.html";
	});
}
