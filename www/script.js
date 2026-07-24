let currentLang = 'python';
let authMode = 'login';
let currentUser = null;
let livePreviewWindow = null;

// xterm.js & WebSocket State
let term = null;
let socket = null;

// Default starter code templates with real-time input statements
const LANGUAGES = {
    python: { file: "main.py", code: `# MTE Real-Time Interactive Python\nname = input("Enter your name: ")\nage = input("Enter your age: ")\n\nprint(f"\\nHello, {name}! Next year you will be {int(age) + 1} years old.")` },
    c: { file: "main.c", code: `#include <stdio.h>\n\nint main() {\n    char name[50];\n    printf("Enter your name: ");\n    scanf("%s", name);\n    printf("\\nWelcome to MTE IDE, %s!\\n", name);\n    return 0;\n}` },
    cpp: { file: "main.cpp", code: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    string lang;\n    cout << "What is your favorite language? ";\n    cin >> lang;\n    cout << "\\nAwesome! " << lang << " runs great in MTE IDE!" << endl;\n    return 0;\n}` },
    csharp: { file: "Program.cs", code: `using System;\n\nclass Program {\n    static void Main() {\n        Console.Write("Enter a number: ");\n        int num = Convert.ToInt32(Console.ReadLine());\n        Console.WriteLine($"Square of {num} is {num * num}");\n    }\n}` },
    java: { file: "Main.java", code: `import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        System.out.print("Enter your username: ");\n        String user = scanner.nextLine();\n        System.out.println("\\nHello " + user + ", Java Execution Active!");\n    }\n}` },
    html: { 
        file: "index.html", 
        isWeb: true, 
        code: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>MTE Web App</title>\n</head>\n<body>\n  <div class="card">\n    <h1 id="title">Welcome to MTE IDE</h1>\n    <p id="desc">This preview seamlessly connects HTML, CSS, and JavaScript.</p>\n    <button id="actionBtn">Click Me!</button>\n  </div>\n</body>\n</html>` 
    },
    css: { 
        file: "style.css", 
        isWeb: true, 
        code: `body {\n  background-color: #0f172a;\n  color: #f8fafc;\n  font-family: 'Segoe UI', sans-serif;\n  display: flex;\n  justify-content: center;\n  align-items: center;\n  height: 100vh;\n  margin: 0;\n}\n\n.card {\n  background: #1e293b;\n  padding: 30px;\n  border-radius: 12px;\n  border: 1px solid #334155;\n  text-align: center;\n}\n\nh1 {\n  color: #38bdf8;\n}\n\nbutton {\n  background: #00e676;\n  border: none;\n  padding: 10px 20px;\n  border-radius: 6px;\n  color: #000;\n  font-weight: bold;\n  cursor: pointer;\n}` 
    },
    javascript: { 
        file: "script.js", 
        isWeb: true, 
        code: `document.addEventListener('DOMContentLoaded', () => {\n  const btn = document.getElementById('actionBtn');\n  const title = document.getElementById('title');\n  const desc = document.getElementById('desc');\n\n  btn.addEventListener('click', () => {\n    title.innerText = "🚀 Interactive Web Live!";\n    desc.innerText = "JavaScript modified the DOM dynamically!";\n  });\n});` 
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const codeInput = document.getElementById('codeInput');
    if (codeInput) {
        codeInput.value = LANGUAGES[currentLang].code;
        updateLineNumbers();

        codeInput.addEventListener('input', updateLineNumbers);
        codeInput.addEventListener('scroll', () => {
            const lineNumbers = document.getElementById('lineNumbers');
            if (lineNumbers) lineNumbers.scrollTop = codeInput.scrollTop;
        });

        // Tab Key Indentation
        codeInput.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                const start = codeInput.selectionStart;
                const end = codeInput.selectionEnd;
                const tabSetting = document.getElementById('tabSetting');
                const spaces = " ".repeat(parseInt(tabSetting ? tabSetting.value : 4) || 4);
                codeInput.value = codeInput.value.substring(0, start) + spaces + codeInput.value.substring(end);
                codeInput.selectionStart = codeInput.selectionEnd = start + spaces.length;
                updateLineNumbers();
            }
        });
    }

    // Initialize xterm.js
    initXterm();

    // Load Session
    loadUserSession();

    // Tab Switcher
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
            if (codeInput) LANGUAGES[currentLang].code = codeInput.value;
            currentLang = tab.getAttribute('data-lang');
            
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            if (codeInput) {
                codeInput.value = LANGUAGES[currentLang].code;
                updateLineNumbers();
            }
        });
    });

    // UI Buttons Events
    document.getElementById('menuBtn')?.addEventListener('click', () => {
        document.getElementById('sidebar')?.classList.add('open');
        document.getElementById('overlay')?.classList.add('active');
    });

    document.getElementById('overlay')?.addEventListener('click', closeDrawers);
    document.getElementById('loginBtn')?.addEventListener('click', () => openModal('authModal'));
    document.getElementById('downloadBtn')?.addEventListener('click', downloadActiveCode);
    document.getElementById('openNewTabBtn')?.addEventListener('click', openWebPreviewInNewWindow);
    document.getElementById('settingsHeaderBtn')?.addEventListener('click', () => openModal('settingsModal'));
    document.getElementById('sidebarLoginBtn')?.addEventListener('click', () => { closeDrawers(); openModal('authModal'); });
    document.getElementById('sidebarProfileBtn')?.addEventListener('click', () => { closeDrawers(); openProfileModal(); });
    document.getElementById('sidebarLogoutBtn')?.addEventListener('click', logoutUser);
    document.getElementById('sidebarThemeBtn')?.addEventListener('click', () => { closeDrawers(); openModal('customizationModal'); });
    document.getElementById('sidebarSettingsBtn')?.addEventListener('click', () => { closeDrawers(); openModal('settingsModal'); });

    document.getElementById('closeTerminalBtn')?.addEventListener('click', () => {
        document.getElementById('terminal')?.classList.add('collapsed');
        if (socket) socket.close();
    });

    document.querySelectorAll('.close-modal').forEach(b => {
        b.addEventListener('click', () => closeModal(b.getAttribute('data-close')));
    });

    // Auth Event Switchers
    document.getElementById('tabLogin')?.addEventListener('click', () => setAuthMode('login'));
    document.getElementById('tabRegister')?.addEventListener('click', () => setAuthMode('register'));
    document.getElementById('authForm')?.addEventListener('submit', handleAuthSubmit);
    document.getElementById('profileForm')?.addEventListener('submit', handleProfileUpdate);

    // Theme Switcher
    document.querySelectorAll('.theme-option').forEach(opt => {
        opt.addEventListener('click', () => {
            document.documentElement.setAttribute('data-theme', opt.getAttribute('data-theme'));
            document.querySelectorAll('.theme-option').forEach(o => o.classList.remove('active'));
            opt.classList.add('active');
        });
    });

    // Execute Code Event
    document.getElementById('runBtn')?.addEventListener('click', executeCodeRealtime);
});

// Initialize xterm.js Terminal Instance
function initXterm() {
    const termContainer = document.getElementById('xtermTerminal');
    if (!termContainer || term) return;

    term = new Terminal({
        cursorBlink: true,
        fontSize: 13,
        fontFamily: "'Courier New', Courier, monospace",
        theme: {
            background: '#0d0d0f',
            foreground: '#26ef55',
            cursor: '#00e676'
        }
    });

    term.open(termContainer);

    // Send keystrokes directly over WebSocket stream
    term.onData(data => {
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'input', data: data }));
        }
    });
}

// Real-Time Interactive Code Execution via WebSocket
function executeCodeRealtime() {
    const terminal = document.getElementById('terminal');
    const iframe = document.getElementById('webPreview');
    const codeInput = document.getElementById('codeInput');

    if (LANGUAGES[currentLang].isWeb) {
        if (terminal) terminal.classList.add('collapsed');
        openWebPreviewInNewWindow();
        return;
    }

    if (terminal) terminal.classList.remove('collapsed');
    if (iframe) iframe.style.display = "none";

    term.clear();
    term.writeln('\x1b[33m[MTE Engine] Connecting to Real-Time Interactive Container...\x1b[0m\r\n');

    const sourceCode = codeInput ? codeInput.value : "";
    const serverUrl = document.getElementById('wsServerInput')?.value || "wss://mte-terminal-server.onrender.com";

    if (socket) socket.close();

    try {
        socket = new WebSocket(serverUrl);

        socket.onopen = () => {
            term.writeln('\x1b[32m[Connected] Running session...\x1b[0m\r\n');
            socket.send(JSON.stringify({
                type: 'run',
                language: currentLang,
                code: sourceCode
            }));
        };

        socket.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.type === 'output') {
                term.write(msg.data);
            }
        };

        socket.onerror = () => {
            term.writeln('\r\n\x1b[31m[Error] Connection to execution backend failed.\x1b[0m');
        };

        socket.onclose = () => {
            term.writeln('\r\n\x1b[90m[Process Exited]\x1b[0m');
        };
    } catch (e) {
        term.writeln(`\r\n\x1b[31mExecution Error: ${e.message}\x1b[0m`);
    }
}

// Google Sign-In Callback
function handleGoogleSignIn(response) {
    try {
        const profile = parseJwt(response.credential);
        
        currentUser = {
            username: profile.name || profile.email.split('@')[0],
            email: profile.email,
            avatar: profile.picture,
            status: "Google Verified Developer",
            bio: "Logged in via Google Authentication"
        };

        localStorage.setItem('mte_ide_session', JSON.stringify(currentUser));
        
        const accounts = JSON.parse(localStorage.getItem('mte_ide_accounts') || '{}');
        accounts[currentUser.username] = currentUser;
        localStorage.setItem('mte_ide_accounts', JSON.stringify(accounts));

        updateProfileUI();
        closeModal('authModal');
    } catch (e) {
        console.error("Google Sign-In Error:", e);
    }
}

function parseJwt(token) {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));

    return JSON.parse(jsonPayload);
}

function updateLineNumbers() {
    const codeInput = document.getElementById('codeInput');
    const lineNumbers = document.getElementById('lineNumbers');
    if (!codeInput || !lineNumbers) return;
    const lines = codeInput.value.split('\n').length;
    let nums = '';
    for (let i = 1; i <= lines; i++) nums += i + '<br>';
    lineNumbers.innerHTML = nums;
}

function openModal(id) {
    document.getElementById(id)?.classList.add('active');
    document.getElementById('overlay')?.classList.add('active');
}

function closeModal(id) {
    document.getElementById(id)?.classList.remove('active');
    document.getElementById('overlay')?.classList.remove('active');
}

function closeDrawers() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
    document.getElementById('overlay')?.classList.remove('active');
}

function downloadActiveCode() {
    const codeInput = document.getElementById('codeInput');
    if (!codeInput) return;

    const langConfig = LANGUAGES[currentLang];
    const filename = langConfig.file || `code.${currentLang}`;
    const blob = new Blob([codeInput.value], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}

function setAuthMode(mode) {
    authMode = mode;
    const title = document.getElementById('authTitle');
    const submitBtn = document.getElementById('authSubmitBtn');
    const tabLogin = document.getElementById('tabLogin');
    const tabRegister = document.getElementById('tabRegister');

    if (mode === 'login') {
        if (title) title.innerText = "Sign In";
        if (submitBtn) submitBtn.innerText = "Sign In";
        tabLogin?.classList.add('active');
        tabRegister?.classList.remove('active');
    } else {
        if (title) title.innerText = "Register Account";
        if (submitBtn) submitBtn.innerText = "Create Account";
        tabRegister?.classList.add('active');
        tabLogin?.classList.remove('active');
    }
}

function handleAuthSubmit(e) {
    e.preventDefault();
    const userVal = document.getElementById('authUsername')?.value.trim();
    const passVal = document.getElementById('authPassword')?.value.trim();

    if (!userVal || !passVal) return;

    const accounts = JSON.parse(localStorage.getItem('mte_ide_accounts') || '{}');

    if (authMode === 'register') {
        if (accounts[userVal]) {
            alert("Username already exists.");
            return;
        }
        accounts[userVal] = { password: passVal, status: "Active Developer", avatar: "", bio: "" };
        localStorage.setItem('mte_ide_accounts', JSON.stringify(accounts));
        currentUser = { username: userVal, ...accounts[userVal] };
    } else {
        if (!accounts[userVal] || accounts[userVal].password !== passVal) {
            alert("Invalid credentials.");
            return;
        }
        currentUser = { username: userVal, ...accounts[userVal] };
    }

    localStorage.setItem('mte_ide_session', JSON.stringify(currentUser));
    updateProfileUI();
    closeModal('authModal');
}

function loadUserSession() {
    const savedSession = localStorage.getItem('mte_ide_session');
    if (savedSession) {
        currentUser = JSON.parse(savedSession);
        updateProfileUI();
    }
}

function logoutUser() {
    localStorage.removeItem('mte_ide_session');
    currentUser = null;
    updateProfileUI();
    closeDrawers();
}

function updateProfileUI() {
    const profileName = document.getElementById('profileName');
    const profileStatus = document.getElementById('profileStatus');
    const defaultAvatar = document.getElementById('defaultAvatar');
    const userAvatarImg = document.getElementById('userAvatarImg');
    const loginBtn = document.getElementById('sidebarLoginBtn');
    const logoutBtn = document.getElementById('sidebarLogoutBtn');

    if (currentUser) {
        if (profileName) profileName.innerText = currentUser.username;
        if (profileStatus) profileStatus.innerText = currentUser.status || "Active Developer";

        if (currentUser.avatar && userAvatarImg && defaultAvatar) {
            userAvatarImg.src = currentUser.avatar;
            userAvatarImg.style.display = "block";
            defaultAvatar.style.display = "none";
        } else if (defaultAvatar && userAvatarImg) {
            userAvatarImg.style.display = "none";
            defaultAvatar.style.display = "block";
        }

        if (loginBtn) loginBtn.style.display = "none";
        if (logoutBtn) logoutBtn.style.display = "flex";
    } else {
        if (profileName) profileName.innerText = "Guest Developer";
        if (profileStatus) profileStatus.innerText = "Online Compiler Ready";
        if (userAvatarImg) userAvatarImg.style.display = "none";
        if (defaultAvatar) defaultAvatar.style.display = "block";

        if (loginBtn) loginBtn.style.display = "flex";
        if (logoutBtn) logoutBtn.style.display = "none";
    }
}

function openProfileModal() {
    if (!currentUser) {
        openModal('authModal');
        return;
    }
    const editUsername = document.getElementById('editUsername');
    const editStatus = document.getElementById('editStatus');
    const editAvatar = document.getElementById('editAvatar');
    const editBio = document.getElementById('editBio');

    if (editUsername) editUsername.value = currentUser.username;
    if (editStatus) editStatus.value = currentUser.status || '';
    if (editAvatar) editAvatar.value = currentUser.avatar || '';
    if (editBio) editBio.value = currentUser.bio || '';

    openModal('profileModal');
}

function handleProfileUpdate(e) {
    e.preventDefault();
    if (!currentUser) return;

    const newName = document.getElementById('editUsername')?.value.trim();
    const newStatus = document.getElementById('editStatus')?.value.trim();
    const newAvatar = document.getElementById('editAvatar')?.value.trim();
    const newBio = document.getElementById('editBio')?.value.trim();

    const accounts = JSON.parse(localStorage.getItem('mte_ide_accounts') || '{}');

    delete accounts[currentUser.username];
    currentUser.username = newName;
    currentUser.status = newStatus;
    currentUser.avatar = newAvatar;
    currentUser.bio = newBio;

    accounts[newName] = {
        password: currentUser.password,
        status: newStatus,
        avatar: newAvatar,
        bio: newBio
    };

    localStorage.setItem('mte_ide_accounts', JSON.stringify(accounts));
    localStorage.setItem('mte_ide_session', JSON.stringify(currentUser));

    updateProfileUI();
    closeModal('profileModal');
}

function getFullWebDocument() {
    const codeInput = document.getElementById('codeInput');
    if (codeInput) LANGUAGES[currentLang].code = codeInput.value;

    return `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>${LANGUAGES['css'].code}</style>
        </head>
        <body style="margin: 0; padding: 0;">
            ${LANGUAGES['html'].code}
            <script>${LANGUAGES['javascript'].code}<\/script>
        </body>
        </html>
    `;
}

function openWebPreviewInNewWindow() {
    const fullContent = getFullWebDocument();

    try {
        const previewWindow = window.open('about:blank', '_blank');
        if (previewWindow && !previewWindow.closed && typeof previewWindow.closed !== 'undefined') {
            previewWindow.document.open();
            previewWindow.document.write(fullContent);
            previewWindow.document.close();
            previewWindow.focus();
            return;
        }
    } catch (e) {
        console.warn("Pop-up blocked, falling back to embedded frame.", e);
    }

    const terminal = document.getElementById('terminal');
    const iframe = document.getElementById('webPreview');

    if (terminal && iframe) {
        terminal.classList.remove('collapsed');
        iframe.style.display = "block";
        iframe.srcdoc = fullContent;
    }
}