// 恩尼格玛机常量定义
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// 转子和反射器配置 (二战德军 Enigma I / M3)
const ROTORS = {
    "I": { wiring: "EKMFLGDQVZNTOWYHXUSPAIBRCJ", notch: "Q" },
    "II": { wiring: "AJDKSIRUXBLHWTMCQGZNPYFVOE", notch: "E" },
    "III": { wiring: "BDFHJLCPRTXVZNYEIWGAKMUSQO", notch: "V" },
    "IV": { wiring: "ESOVPZJAYQUIRHXLNFTGKDCMWB", notch: "J" },
    "V": { wiring: "VZBRGITYUPSDNHLXAWMJQOFECK", notch: "Z" }
};

const REFLECTORS = {
    "B": "YRUHQSLDPXNGOKMIEBFZCWVJAT",
    "C": "FVPJIAOYEDRZXWGCTKUQSBNMHL"
};

// 键盘布局 (德语 QWERTZ)
const KEYBOARD_LAYOUT = [
    ['Q','W','E','R','T','Z','U','I','O'],
    ['A','S','D','F','G','H','J','K'],
    ['P','Y','X','C','V','B','N','M','L']
];

// 机体状态变量
let machine = {
    rotors: {
        l: { type: "I", pos: 0, ring: 0 },
        m: { type: "II", pos: 0, ring: 0 },
        r: { type: "III", pos: 0, ring: 0 }
    },
    reflector: "B",
    plugboard: {}
};

// 初始化 UI
function initUI() {
    const lampboard = document.getElementById("lampboard");
    const keyboard = document.getElementById("keyboard");

    if (!lampboard || !keyboard) return; // Not on the Enigma page

    // 生成灯板和键盘
    KEYBOARD_LAYOUT.forEach(row => {
        let lampRow = document.createElement("div");
        lampRow.className = "row";
        let keyRow = document.createElement("div");
        keyRow.className = "row";

        row.forEach(char => {
            // 灯
            let lamp = document.createElement("div");
            lamp.className = "lamp";
            lamp.id = `lamp-${char}`;
            lamp.innerText = char;
            lampRow.appendChild(lamp);

            // 按键
            let key = document.createElement("div");
            key.className = "key";
            key.id = `key-${char}`;
            key.innerText = char;
            
            // 鼠标按下事件
            key.addEventListener("mousedown", () => handleKeyPress(char));
            key.addEventListener("mouseup", () => handleKeyRelease(char));
            key.addEventListener("mouseleave", () => handleKeyRelease(char));
            
            // 触摸事件（移动端）
            key.addEventListener("touchstart", (e) => { e.preventDefault(); handleKeyPress(char); });
            key.addEventListener("touchend", (e) => { e.preventDefault(); handleKeyRelease(char); });
            
            keyRow.appendChild(key);
        });

        lampboard.appendChild(lampRow);
        keyboard.appendChild(keyRow);
    });

    // 监听物理键盘
    document.addEventListener("keydown", (e) => {
        if (e.repeat) return;
        const char = e.key.toUpperCase();
        if (ALPHABET.includes(char) && document.activeElement.tagName !== "INPUT") {
            handleKeyPress(char);
        }
    });

    document.addEventListener("keyup", (e) => {
        const char = e.key.toUpperCase();
        if (ALPHABET.includes(char)) {
            handleKeyRelease(char);
        }
    });

    // 监听设置变化
    document.querySelectorAll("select, input[type='number']").forEach(el => {
        el.addEventListener("change", updateSettings);
    });

    document.getElementById("plugboard-input").addEventListener("input", parsePlugboard);
    
    updateSettings();
}

// 核心加密逻辑：转子步进
function stepRotors() {
    let rType = machine.rotors.r.type;
    let mType = machine.rotors.m.type;
    
    let rNotch = ALPHABET.indexOf(ROTORS[rType].notch);
    let mNotch = ALPHABET.indexOf(ROTORS[mType].notch);

    let stepM = machine.rotors.r.pos === rNotch;
    let stepL = machine.rotors.m.pos === mNotch;

    // 双步进异常 (Double stepping anomaly)
    // 当中转子在缺口位置时，它不仅会带动左转子，还会自己再走一步
    if (stepL) {
        machine.rotors.l.pos = (machine.rotors.l.pos + 1) % 26;
        machine.rotors.m.pos = (machine.rotors.m.pos + 1) % 26;
        machine.rotors.r.pos = (machine.rotors.r.pos + 1) % 26;
    } else if (stepM) {
        machine.rotors.m.pos = (machine.rotors.m.pos + 1) % 26;
        machine.rotors.r.pos = (machine.rotors.r.pos + 1) % 26;
    } else {
        machine.rotors.r.pos = (machine.rotors.r.pos + 1) % 26;
    }

    updateRotorDisplays();
}

// 单个转子通过逻辑 (正向/反向)
function passRotor(signal, rotorConfig, forward) {
    let wiring = ROTORS[rotorConfig.type].wiring;
    let pos = rotorConfig.pos;
    let ring = rotorConfig.ring;
    
    let offset = (pos - ring + 26) % 26;
    let contactIn = (signal + offset) % 26;
    
    let contactOut;
    if (forward) {
        // 右到左
        let charOut = wiring[contactIn];
        contactOut = ALPHABET.indexOf(charOut);
    } else {
        // 左到右 (反向)
        let charIn = ALPHABET[contactIn];
        contactOut = wiring.indexOf(charIn);
    }
    
    return (contactOut - offset + 26) % 26;
}

// 整个机器加密一个字符
function encryptChar(char) {
    let signal = ALPHABET.indexOf(char);
    
    // 1. 插线板输入
    signal = applyPlugboard(signal);
    
    // 2. 转子正向传递 (右 -> 中 -> 左)
    signal = passRotor(signal, machine.rotors.r, true);
    signal = passRotor(signal, machine.rotors.m, true);
    signal = passRotor(signal, machine.rotors.l, true);
    
    // 3. 反射器
    let reflectorWiring = REFLECTORS[machine.reflector];
    signal = ALPHABET.indexOf(reflectorWiring[signal]);
    
    // 4. 转子反向传递 (左 -> 中 -> 右)
    signal = passRotor(signal, machine.rotors.l, false);
    signal = passRotor(signal, machine.rotors.m, false);
    signal = passRotor(signal, machine.rotors.r, false);
    
    // 5. 插线板输出
    signal = applyPlugboard(signal);
    
    return ALPHABET[signal];
}

function applyPlugboard(signal) {
    let char = ALPHABET[signal];
    if (machine.plugboard[char]) {
        return ALPHABET.indexOf(machine.plugboard[char]);
    }
    return signal;
}

// UI 交互处理
let currentlyPressed = null;

function handleKeyPress(char) {
    if (currentlyPressed) return; // 一次只能按一个键
    currentlyPressed = char;
    
    let keyEl = document.getElementById(`key-${char}`);
    if (keyEl) keyEl.classList.add("pressed");

    // 步进
    stepRotors();
    
    // 加密
    let encryptedChar = encryptChar(char);
    
    // 点亮灯
    let lampEl = document.getElementById(`lamp-${encryptedChar}`);
    if (lampEl) lampEl.classList.add("active");
    
    // 记录文本
    let inputLog = document.getElementById("input-text");
    let outputLog = document.getElementById("output-text");
    
    inputLog.value += char;
    outputLog.value += encryptedChar;
    
    inputLog.scrollTop = inputLog.scrollHeight;
    outputLog.scrollTop = outputLog.scrollHeight;
}

function handleKeyRelease(char) {
    if (currentlyPressed === char) {
        let keyEl = document.getElementById(`key-${char}`);
        if (keyEl) keyEl.classList.remove("pressed");
        
        // 熄灭所有灯
        document.querySelectorAll(".lamp").forEach(el => el.classList.remove("active"));
        currentlyPressed = null;
    }
}

// UI 按钮手动步进转子
function stepRotor(pos, dir) {
    machine.rotors[pos].pos = (machine.rotors[pos].pos + dir + 26) % 26;
    updateRotorDisplays();
}

// 从UI读取配置并更新
function updateSettings() {
    machine.reflector = document.getElementById("reflector-type").value;
    
    ["l", "m", "r"].forEach(pos => {
        machine.rotors[pos].type = document.getElementById(`rotor-${pos}-type`).value;
        // 环设置 1-26 对应 0-25
        machine.rotors[pos].ring = parseInt(document.getElementById(`rotor-${pos}-ring`).value) - 1;
    });
    
    updateRotorDisplays();
}

// 更新转子显示窗口
function updateRotorDisplays() {
    ["l", "m", "r"].forEach(pos => {
        let char = ALPHABET[machine.rotors[pos].pos];
        document.getElementById(`rotor-${pos}-pos`).innerText = char;
    });
}

// 解析插线板输入
function parsePlugboard() {
    let input = document.getElementById("plugboard-input").value.toUpperCase();
    let errorEl = document.getElementById("plugboard-error");
    let pairs = input.trim().split(/\s+/);
    
    let newPb = {};
    let usedChars = new Set();
    let valid = true;
    let errMsg = "";
    
    if (input.trim() === "") {
        machine.plugboard = {};
        errorEl.innerText = "";
        return;
    }

    if (pairs.length > 10) {
        valid = false;
        errMsg = "Maximal 10 Verbindungen erlaubt.";
    } else {
        for (let pair of pairs) {
            if (pair.length !== 2) {
                valid = false;
                errMsg = "Jedes Paar muss aus 2 Buchstaben bestehen.";
                break;
            }
            let a = pair[0], b = pair[1];
            if (!ALPHABET.includes(a) || !ALPHABET.includes(b)) {
                valid = false;
                errMsg = "Nur Buchstaben A-Z erlaubt.";
                break;
            }
            if (a === b) {
                valid = false;
                errMsg = "Ein Buchstabe kann nicht mit sich selbst verbunden werden.";
                break;
            }
            if (usedChars.has(a) || usedChars.has(b)) {
                valid = false;
                errMsg = "Jeder Buchstabe kann nur einmal verbunden werden.";
                break;
            }
            usedChars.add(a);
            usedChars.add(b);
            newPb[a] = b;
            newPb[b] = a;
        }
    }
    
    if (valid) {
        machine.plugboard = newPb;
        errorEl.innerText = "";
        errorEl.style.color = "#55ff55";
        errorEl.innerText = "Steckerbrett-Einstellungen aktiv";
        setTimeout(() => { if (errorEl.innerText === "Steckerbrett-Einstellungen aktiv") errorEl.innerText = ""; }, 2000);
    } else {
        errorEl.style.color = "#ff5555";
        errorEl.innerText = errMsg;
    }
}

function clearText() {
    document.getElementById("input-text").value = "";
    document.getElementById("output-text").value = "";
}

// 初始化
document.addEventListener("DOMContentLoaded", function() {
    try {
        initUI();
    } catch (e) {
        document.body.innerHTML += `<div style="color:red; position:fixed; top:0; left:0; z-index:9999; background:black; padding:20px; font-size:20px;">Error: ${e.message} <br> ${e.stack}</div>`;
    }
});
