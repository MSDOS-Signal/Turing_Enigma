
    let document = { 
        getElementById: () => ({ value: '', innerText: '', addEventListener: ()=>{}, classList: {add:()=>{}, remove:()=>{}} }),
        querySelectorAll: () => ([]),
        addEventListener: () => {}
    };
    let window = { onload: null, onclick: null };
    let setTimeout = () => {};
    let requestAnimationFrame = () => {};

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


    // 引入全局作用域中Enigma机器的配置（因为在index.html中先加载了script.js）
// 注意：为了让Bombe能够独立计算，我们需要创建一个独立的加密实例函数，或者重用script.js中的函数
// 由于原本script.js中依赖了全局状态 machine，我们需要自己写一个纯函数的加密测试逻辑。

const BOMBE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const BOMBE_ROTORS = {
    "I": { wiring: "EKMFLGDQVZNTOWYHXUSPAIBRCJ", notch: "Q" },
    "II": { wiring: "AJDKSIRUXBLHWTMCQGZNPYFVOE", notch: "E" },
    "III": { wiring: "BDFHJLCPRTXVZNYEIWGAKMUSQO", notch: "V" },
    "IV": { wiring: "ESOVPZJAYQUIRHXLNFTGKDCMWB", notch: "J" },
    "V": { wiring: "VZBRGITYUPSDNHLXAWMJQOFECK", notch: "Z" }
};

const BOMBE_REFLECTOR = "YRUHQSLDPXNGOKMIEBFZCWVJAT"; // UKW B

// 纯函数：给定转子配置和位置，加密一个字符
function testEncryptChar(char, config) {
    let signal = BOMBE_ALPHABET.indexOf(char);
    
    // 正向传递 (右 -> 中 -> 左)
    signal = testPassRotor(signal, config.r, true);
    signal = testPassRotor(signal, config.m, true);
    signal = testPassRotor(signal, config.l, true);
    
    // 反射器 B
    signal = BOMBE_ALPHABET.indexOf(BOMBE_REFLECTOR[signal]);
    
    // 反向传递 (左 -> 中 -> 右)
    signal = testPassRotor(signal, config.l, false);
    signal = testPassRotor(signal, config.m, false);
    signal = testPassRotor(signal, config.r, false);
    
    return BOMBE_ALPHABET[signal];
}

function testPassRotor(signal, rotorConfig, forward) {
    let wiring = BOMBE_ROTORS[rotorConfig.type].wiring;
    let pos = rotorConfig.pos;
    let ring = rotorConfig.ring || 0; // 简化：假设Ringstellung为01(即索引0)
    
    let offset = (pos - ring + 26) % 26;
    let contactIn = (signal + offset) % 26;
    
    let contactOut;
    if (forward) {
        contactOut = BOMBE_ALPHABET.indexOf(wiring[contactIn]);
    } else {
        contactOut = wiring.indexOf(BOMBE_ALPHABET[contactIn]);
    }
    
    return (contactOut - offset + 26) % 26;
}

function stepTestRotors(config) {
    let rNotch = BOMBE_ALPHABET.indexOf(BOMBE_ROTORS[config.r.type].notch);
    let mNotch = BOMBE_ALPHABET.indexOf(BOMBE_ROTORS[config.m.type].notch);

    let stepM = config.r.pos === rNotch;
    let stepL = config.m.pos === mNotch;

    if (stepL) {
        config.l.pos = (config.l.pos + 1) % 26;
        config.m.pos = (config.m.pos + 1) % 26;
        config.r.pos = (config.r.pos + 1) % 26;
    } else if (stepM) {
        config.m.pos = (config.m.pos + 1) % 26;
        config.r.pos = (config.r.pos + 1) % 26;
    } else {
        config.r.pos = (config.r.pos + 1) % 26;
    }
}

// ----------------- UI 和动画逻辑 -----------------

// 初始化3列转鼓
function initBombeUI() {
    const matrix = document.getElementById("drums-matrix");
    matrix.innerHTML = "";
    
    const labels = ["Test Bank 1", "Test Bank 2", "Test Bank 3"];
    
    for(let i=0; i<3; i++) {
        let col = document.createElement("div");
        col.className = "drum-column";
        col.innerHTML = `<div class="column-label">${labels[i]}</div>`;
        
        // 每个Bank有 左、中、右 3个转鼓
        for(let j=0; j<3; j++) {
            let drum = document.createElement("div");
            drum.className = "drum";
            drum.id = `drum-${i}-${j}`;
            drum.innerHTML = `<div class="drum-char" id="char-${i}-${j}">A</div>`;
            col.appendChild(drum);
        }
        matrix.appendChild(col);
    }
}

let crackingInterval = null;
let isCracking = false;

async function startCracking() {
    if(isCracking) return;
    
    const cipher = document.getElementById("cipher-input").value.toUpperCase();
    const crib = document.getElementById("crib-input").value.toUpperCase();
    const statusBox = document.getElementById("status-display");
    const resultBox = document.getElementById("result-display");
    
    if(!cipher || !crib || cipher.length !== crib.length) {
        statusBox.innerText = "ERROR: Ciphertext & Crib must match in length!";
        statusBox.style.color = "#ff4500";
        return;
    }
    
    isCracking = true;
    statusBox.innerText = "SPINNING DRUMS... SEARCHING MATCH...";
    statusBox.style.color = "#d4af37";
    resultBox.innerText = "";
    
    document.querySelector(".crack-btn").style.display = "none";
    document.querySelector(".stop-btn").style.display = "inline-block";
    
    // 开启所有鼓的视觉旋转动画
    document.querySelectorAll(".drum").forEach(d => d.classList.add("spinning"));
    
    // 在后台进行穷举搜索
    // 真实Bombe是通过电路闭合同时测试，这里用JS模拟异步搜索
    let result = await searchSettings(cipher, crib);
    
    stopCrackingAnim();
    
    if(result) {
        statusBox.innerText = "MATCH FOUND!";
        statusBox.style.color = "#32cd32";
        resultBox.innerText = `Rotor Types: ${result.types.join(", ")}\nStart Pos: ${result.startPos.join("")}`;
        
        // 停止动画并显示最终字母
        setDrumsStatic(result.startPos.join(""));
    } else {
        statusBox.innerText = "NO MATCH FOUND (Try another crib)";
        statusBox.style.color = "#ff4500";
    }
}

function stopCracking() {
    if(!isCracking) return;
    stopCrackingAnim();
    document.getElementById("status-display").innerText = "ABORTED BY OPERATOR";
    document.getElementById("status-display").style.color = "#ff4500";
}

function stopCrackingAnim() {
    isCracking = false;
    document.querySelector(".crack-btn").style.display = "inline-block";
    document.querySelector(".stop-btn").style.display = "none";
    document.querySelectorAll(".drum").forEach(d => d.classList.remove("spinning"));
}

function setDrumsStatic(posString) {
    // 把结果应用到UI上，让转鼓停在对应的字母上
    for(let i=0; i<3; i++) {
        for(let j=0; j<3; j++) {
            document.getElementById(`char-${i}-${j}`).innerText = posString[j];
        }
    }
}

// 穷举模拟破解核心逻辑 (简化版Bombe：不含插线板破解，仅寻找转子初始位置)
// 为了演示效果，只测试预设的转子组合：I, II, III
function searchSettings(cipher, crib) {
    return new Promise((resolve) => {
        let types = ["I", "II", "III"];
        
        let l = 0, m = 0, r = 0;
        
        // 分帧计算，避免阻塞主线程，同时让UI动画跑一会儿
        function computeBatch() {
            if(!isCracking) return resolve(null);
            
            let batchSize = 1000;
            while(batchSize-- > 0) {
                // 测试当前设置
                let config = {
                    l: { type: types[0], pos: l, ring: 0 },
                    m: { type: types[1], pos: m, ring: 0 },
                    r: { type: types[2], pos: r, ring: 0 }
                };
                
                let match = true;
                // 模拟输入文本并加密
                for(let k=0; k<cipher.length; k++) {
                    stepTestRotors(config);
                    let c = testEncryptChar(cipher[k], config);
                    if(c !== crib[k]) {
                        match = false;
                        break;
                    }
                }
                
                if(match) {
                    return resolve({
                        types: types,
                        startPos: [BOMBE_ALPHABET[l], BOMBE_ALPHABET[m], BOMBE_ALPHABET[r]]
                    });
                }
                
                // 递增初始位置 (26 * 26 * 26 = 17576 种可能)
                r++;
                if(r >= 26) { r = 0; m++; }
                if(m >= 26) { m = 0; l++; }
                if(l >= 26) {
                    // 所有位置搜索完毕
                    return resolve(null);
                }
            }
            
            // 下一帧继续
            requestAnimationFrame(computeBatch);
        }
        
        // 延迟一点启动，让CSS动画先跑起来
        setTimeout(() => requestAnimationFrame(computeBatch), 1000);
    });
}


    
    let config = {
        l: { type: 'I', pos: 0, ring: 0 },
        m: { type: 'II', pos: 0, ring: 0 },
        r: { type: 'III', pos: 0, ring: 0 }
    };
    let cipher = 'MFHVP';
    let crib = 'HELLO';
    let match = true;
    for(let k=0; k<cipher.length; k++) {
        stepTestRotors(config);
        let c = testEncryptChar(cipher[k], config);
        console.log(cipher[k], '->', c, ' expected:', crib[k], ' config.r.pos:', config.r.pos);
        if(c !== crib[k]) {
            match = false;
        }
    }
    console.log('Match?', match);
