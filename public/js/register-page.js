const registrationView = document.getElementById("registrationView");
        const otpView = document.getElementById("otpView");

        const registerForm = document.getElementById("registerForm");
        const otpForm = document.getElementById("otpForm");

        const registerMessage = document.getElementById("registerMessage");
        const otpMessage = document.getElementById("otpMessage");
        const passwordInput = document.getElementById("password");
        const confirmPasswordInput = document.getElementById("confirmPassword");
        const confirmPasswordFeedback = document.getElementById("confirmPasswordFeedback");

        const emailTab = document.getElementById("emailTab");
        const phoneTab = document.getElementById("phoneTab");

        const emailGroup = document.getElementById("emailGroup");
        const phoneGroup = document.getElementById("phoneGroup");

        const registerButton = document.getElementById("registerButton");
        const verifyButton = document.getElementById("verifyButton");
        const resendButton = document.getElementById("resendOtp");

        const GOOGLE_CLIENT_ID = "739688046500-notkt1q3m2ptdaq7eej1kebkj3g7mqbl.apps.googleusercontent.com";
        let registrationMethod = "email";
        let currentLanguage = localStorage.getItem("civicFixLanguage") || "en";

        const messages = {
            en: {
                passwordShort: "Password must contain at least 8 characters.",
                passwordMismatch: "The passwords do not match.",
                passwordMatched: "Passwords match.",
                invalidEmail: "Please enter a valid email address.",
                emailRecipientRejected: "The mail server rejected this email address. Check it and enter an existing email address.",
                invalidPhone: "Enter a valid Bangladesh mobile number.",
                emailOnly: "Email registration is available now. Phone registration is coming soon.",
                phoneSuccess: "Phone account created. Redirecting to your portal...",
                googleConfig: "Google sign-in is not configured. Add your Google Web Client ID first.",
                registerFailed: "Registration failed.",
                verifyFailed: "OTP verification failed.",
                connectionError: "Could not connect to the server.",
                invalidOtp: "Please enter a valid 6-digit OTP.",
                registerLoading: "Please wait...",
                verifyLoading: "Verifying...",
                register: "Create Account",
                verify: "Verify & Continue",
                resendSuccess: "A new OTP has been sent.",
                googleSoon: "Google registration is coming soon.",
                emailOtp: "Enter the 6-digit verification code sent to",
                checkInbox: "Check your inbox and spam folder.",
                otpSent: "OTP sent successfully."
            },
            bn: {
                passwordShort: "পাসওয়ার্ডে কমপক্ষে ৮টি অক্ষর থাকতে হবে।",
                passwordMismatch: "পাসওয়ার্ড দুটি মিলছে না।",
                passwordMatched: "পাসওয়ার্ড মিলেছে।",
                invalidEmail: "সঠিক ইমেইল ঠিকানা লিখুন।",
                emailRecipientRejected: "মেইল সার্ভার এই ঠিকানাটি গ্রহণ করেনি। ঠিকানাটি যাচাই করে একটি চালু ইমেইল ঠিকানা লিখুন।",
                invalidPhone: "সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।",
                emailOnly: "ইমেইল নিবন্ধন এখন চালু আছে। ফোন নিবন্ধন শীঘ্রই আসছে।",
                phoneSuccess: "ফোন অ্যাকাউন্ট তৈরি হয়েছে। পোর্টালে নেওয়া হচ্ছে...",
                googleConfig: "Google sign-in সেটআপ করা নেই। আগে Google Web Client ID যোগ করুন।",
                registerFailed: "নিবন্ধন সম্পন্ন হয়নি।",
                verifyFailed: "OTP যাচাই করা যায়নি।",
                connectionError: "সার্ভারের সাথে সংযোগ করা যায়নি।",
                invalidOtp: "৬ সংখ্যার সঠিক OTP লিখুন।",
                registerLoading: "অপেক্ষা করুন...",
                verifyLoading: "যাচাই করা হচ্ছে...",
                register: "অ্যাকাউন্ট তৈরি করুন",
                verify: "যাচাই করে চালিয়ে যান",
                resendSuccess: "নতুন OTP পাঠানো হয়েছে।",
                googleSoon: "Google নিবন্ধন শীঘ্রই চালু হবে।",
                emailOtp: "আপনার ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখুন:",
                checkInbox: "আপনার Inbox এবং Spam ফোল্ডার দেখুন।",
                otpSent: "OTP সফলভাবে পাঠানো হয়েছে।"
            }
        };

        function t(key) {
            return messages[currentLanguage][key] || messages.en[key] || key;
        }

        function showMessage(element, message, type) {
            element.textContent = message;
            element.className = "form-message " + type;
        }

        function clearMessage(element) {
            element.textContent = "";
            element.className = "form-message";
        }

        function updateConfirmPasswordFeedback() {
            const password = passwordInput.value;
            const confirmation = confirmPasswordInput.value;

            confirmPasswordFeedback.className = "password-feedback";
            confirmPasswordFeedback.textContent = "";

            if (!confirmation) {
                confirmPasswordInput.removeAttribute("data-match-state");
                confirmPasswordInput.removeAttribute("aria-invalid");
                return;
            }

            if (password !== confirmation) {
                confirmPasswordFeedback.classList.add("error");
                confirmPasswordFeedback.textContent = t("passwordMismatch");
                confirmPasswordInput.dataset.matchState = "error";
                confirmPasswordInput.setAttribute("aria-invalid", "true");
                return;
            }

            confirmPasswordFeedback.classList.add("success");
            confirmPasswordFeedback.textContent = "✓ " + t("passwordMatched");
            confirmPasswordInput.dataset.matchState = "success";
            confirmPasswordInput.setAttribute("aria-invalid", "false");
        }

        passwordInput.addEventListener("input", updateConfirmPasswordFeedback);
        confirmPasswordInput.addEventListener("input", updateConfirmPasswordFeedback);

        // EMAIL / PHONE TABS
        function setMethod(method) {
            registrationMethod = method;

            const isEmail = method === "email";

            emailGroup.classList.toggle("hidden", !isEmail);
            phoneGroup.classList.toggle("hidden", isEmail);

            document.getElementById("email").required = isEmail;
            document.getElementById("phone").required = !isEmail;
            document.getElementById("email").value = "";
            document.getElementById("phone").value = "";

            emailTab.classList.toggle("active", isEmail);
            phoneTab.classList.toggle("active", !isEmail);

            clearMessage(registerMessage);
        }

        emailTab.addEventListener("click", () => setMethod("email"));
        phoneTab.addEventListener("click", () => setMethod("phone"));

        // LANGUAGE
        function setLanguage(language) {
            currentLanguage = language;
            document.documentElement.lang = language;

            document.querySelectorAll("[data-en][data-bn]").forEach(element => {
                element.textContent =
                    language === "bn" ? element.dataset.bn : element.dataset.en;
            });

            const placeholders = {
                fullName: {
                    en: "Enter your full name",
                    bn: "আপনার পুরো নাম লিখুন"
                },
                email: {
                    en: "example@gmail.com",
                    bn: "example@gmail.com"
                },
                phone: {
                    en: "1XXXXXXXXX",
                    bn: "1XXXXXXXXX"
                },
                password: {
                    en: "Create a password",
                    bn: "একটি পাসওয়ার্ড তৈরি করুন"
                },
                confirmPassword: {
                    en: "Enter your password again",
                    bn: "আবার পাসওয়ার্ড লিখুন"
                },
                otp: {
                    en: "Enter 6-digit OTP",
                    bn: "৬ সংখ্যার OTP লিখুন"
                }
            };

            Object.keys(placeholders).forEach(id => {
                const input = document.getElementById(id);
                if (input) {
                    input.placeholder = placeholders[id][language];
                }
            });

            document.getElementById("languageToggle").textContent =
                language === "en" ? "বাংলা" : "English";

            localStorage.setItem("civicFixLanguage", language);
            updateConfirmPasswordFeedback();
        }

        document.getElementById("languageToggle").addEventListener("click", () => {
            setLanguage(currentLanguage === "en" ? "bn" : "en");
        });

        // SHOW OTP SCREEN
        function showOtpScreen(destination) {
            registrationView.classList.add("hidden");
            otpView.classList.remove("hidden");

            document.getElementById("otpDescription").textContent =
                `${t("emailOtp")} ${destination}. ${t("checkInbox")}`;

            document.getElementById("otp").value = "";
            clearMessage(otpMessage);
        }

        function showRegistrationScreen() {
            otpView.classList.add("hidden");
            registrationView.classList.remove("hidden");
            clearMessage(otpMessage);
        }

        // REGISTER ACCOUNT
        registerForm.addEventListener("submit", async function (event) {
            event.preventDefault();
            clearMessage(registerMessage);

            const fullName = document.getElementById("fullName").value.trim();
            const email = document.getElementById("email").value.trim();
            const password = document.getElementById("password").value;
            const confirmPassword = document.getElementById("confirmPassword").value;

            if (password.length < 8) {
                showMessage(registerMessage, t("passwordShort"), "error");
                return;
            }

            if (password !== confirmPassword) {
                showMessage(registerMessage, t("passwordMismatch"), "error");
                return;
            }

            const phone = document.getElementById("phone").value.trim();
            if (registrationMethod === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                showMessage(registerMessage, t("invalidEmail"), "error");
                return;
            }
            if (registrationMethod === "phone" && !/^1[3-9][0-9]{8}$/.test(phone.replace(/\D/g, "").replace(/^0/, ""))) {
                showMessage(registerMessage, t("invalidPhone"), "error");
                return;
            }

            registerButton.disabled = true;
            registerButton.textContent = t("registerLoading");

            try {
                const response = await fetch("/api/auth/register", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        fullName,
                        email: registrationMethod === "email" ? email : undefined,
                        phone: registrationMethod === "phone" ? phone : undefined,
                        password,
                        method: registrationMethod
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    if (data.code === "INVALID_EMAIL_RECIPIENT") {
                        throw new Error(t("emailRecipientRejected"));
                    }
                    throw new Error(data.message || t("registerFailed"));
                }

                if (registrationMethod === "phone") {
                    showMessage(registerMessage, data.message || t("phoneSuccess"), "success");
                    window.setTimeout(() => { window.location.href = data.redirect || "/citizen.html"; }, 700);
                } else {
                    showOtpScreen(data.destination || email);
                    showMessage(otpMessage, data.message || t("otpSent"), "success");
                }

            } catch (error) {
                showMessage(
                    registerMessage,
                    error.message || t("connectionError"),
                    "error"
                );
            } finally {
                registerButton.disabled = false;
                registerButton.textContent = t("register");
            }
        });

        // VERIFY OTP
        otpForm.addEventListener("submit", async function (event) {
            event.preventDefault();
            clearMessage(otpMessage);

            const otp = document.getElementById("otp").value.trim();

            if (!/^[0-9]{6}$/.test(otp)) {
                showMessage(otpMessage, t("invalidOtp"), "error");
                return;
            }

            verifyButton.disabled = true;
            verifyButton.textContent = t("verifyLoading");

            try {
                const response = await fetch("/api/auth/verify-otp", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        otp,
                        method: "email"
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.message || t("verifyFailed"));
                }

                window.location.href = data.redirect || "citizen.html";

            } catch (error) {
                showMessage(
                    otpMessage,
                    error.message || t("connectionError"),
                    "error"
                );
            } finally {
                verifyButton.disabled = false;
                verifyButton.textContent = t("verify");
            }
        });

        // RESEND OTP
        resendButton.addEventListener("click", async function () {
            clearMessage(otpMessage);

            resendButton.disabled = true;

            try {
                const response = await fetch("/api/auth/resend-otp", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        method: "email"
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.message || "Could not resend OTP.");
                }

                showMessage(
                    otpMessage,
                    data.message || t("resendSuccess"),
                    "success"
                );

            } catch (error) {
                showMessage(otpMessage, error.message, "error");
            } finally {
                resendButton.disabled = false;
            }
        });

        // BACK TO REGISTRATION
        document.getElementById("backToRegister").addEventListener("click", function () {
            showRegistrationScreen();
        });

        // GOOGLE REGISTRATION
        async function handleGoogleCredential(response) {
            clearMessage(registerMessage);
            if (!response || !response.credential) {
                showMessage(registerMessage, "Google did not return a sign-in credential.", "error");
                return;
            }

            const googleButton = document.getElementById("googleRegister");
            googleButton.style.pointerEvents = "none";
            try {
                const result = await fetch("/api/auth/google", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({ credential: response.credential })
                });
                const data = await result.json();
                if (!result.ok || !data.success) throw new Error(data.message || "Google sign-in failed.");
                if (data.otpRequired) {
                    showOtpScreen(data.destination || "");
                    showMessage(otpMessage, data.message || t("otpSent"), "success");
                    return;
                }
                showMessage(registerMessage, data.message || "Google sign-in successful.", "success");
                window.setTimeout(() => { window.location.href = data.redirect || "/citizen.html"; }, 500);
            } catch (error) {
                showMessage(registerMessage, error.message || "Could not connect to the server.", "error");
                googleButton.style.pointerEvents = "";
            }
        }

        function initializeGoogleSignIn() {
            if (!window.google || !window.google.accounts || !window.google.accounts.id) {
                window.setTimeout(initializeGoogleSignIn, 150);
                return;
            }

            if (GOOGLE_CLIENT_ID.startsWith("YOUR_")) {
                showMessage(registerMessage, t("googleConfig"), "error");
                return;
            }

            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: handleGoogleCredential
            });
            window.google.accounts.id.renderButton(
                document.getElementById("googleRegister"),
                { theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: 320 }
            );
        }

        initializeGoogleSignIn();

        // INITIALIZE
        setLanguage(currentLanguage);
        setMethod("email");
