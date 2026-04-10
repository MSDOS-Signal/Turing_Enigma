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

document.addEventListener("DOMContentLoaded", initBombeUI);