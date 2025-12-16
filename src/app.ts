import { init_mqtt, setCallbacks, sendDoorCommand } from "./mqtt.ts";
import { init_ws_connection } from "./ws.ts";

init_ws_connection();

// DOM元素
const statusIndicator = document.getElementById("statusIndicator") as HTMLElement;
const statusText = document.getElementById("statusText") as HTMLElement;
const sprayControlBtn = document.getElementById("sprayControlBtn") as HTMLButtonElement;
const messageLog = document.getElementById("messageLog") as HTMLElement;
const alarmLog = document.getElementById("alarmLog") as HTMLElement;
const mqttStatus = document.getElementById("mqttStatus") as HTMLElement;

// 传感器状态元素
const smokeValue = document.getElementById("smokeValue") as HTMLElement;
const flameValue = document.getElementById("flameValue") as HTMLElement;
const confidenceValue = document.getElementById("confidenceValue") as HTMLElement;
const sprayerValue = document.getElementById("sprayerValue") as HTMLElement;

// 系统状态
let systemState: string = "normal";
let sprayerState: string = "closed";

// 初始化应用
function initApp() {
    // 设置MQTT回调函数
    setCallbacks.onMQTTStatusChange(updateMQTTConnectionStatus);
    setCallbacks.onLog(addMessageLog);
    setCallbacks.onDoorStateChange(updateSystemState); // 复用此回调函数处理系统状态
    setCallbacks.onCardEvent(addAlarmLog); // 复用此回调函数处理报警事件

    // 初始化MQTT连接
    init_mqtt();

    // 设置控制按钮事件
    sprayControlBtn.addEventListener("click", handleSprayControl);

    // 记录初始状态
    addMessageLog("火灾报警系统已启动");
    updateSystemStateUI();
}

// 处理喷头控制
function handleSprayControl() {
    // 触发按钮点击动画
    sprayControlBtn.classList.add('click-animation');
    setTimeout(() => sprayControlBtn.classList.remove('click-animation'), 300);

    // 发送MQTT指令
    const command = sprayerState === "closed" ? "open" : "close";
    const success = sendDoorCommand(command);

    if (success) {
        // 更新UI状态
        sprayerState = command === "open" ? "opening" : "closing";
        updateSystemStateUI();
        addMessageLog(`正在${command === "open" ? "开启" : "关闭"}喷头...`);
    }
}

// 更新系统状态UI
function updateSystemStateUI() {
    // 清除所有动画类
    statusIndicator.classList.remove('alarm-animation', 'normal-animation');

    // 根据系统状态更新UI
    switch (systemState) {
        case "normal":
            statusIndicator.className = "status-indicator normal normal-animation";
            statusIndicator.textContent = "✅";
            statusText.textContent = "系统正常";
            break;
        case "alarm":
            statusIndicator.className = "status-indicator alarm alarm-animation";
            statusIndicator.textContent = "🚨";
            statusText.textContent = "火灾报警";
            break;
        default:
            statusIndicator.className = "status-indicator unknown";
            statusText.textContent = "未知状态";
    }

    // 根据喷头状态更新按钮文本
    switch (sprayerState) {
        case "closed":
            sprayControlBtn.textContent = "手动开启喷头";
            sprayControlBtn.disabled = false;
            break;
        case "open":
            sprayControlBtn.textContent = "手动关闭喷头";
            sprayControlBtn.disabled = false;
            break;
        case "opening":
        case "closing":
            sprayControlBtn.textContent = "操作中...";
            sprayControlBtn.disabled = true;
            break;
    }

    // 动画完成后移除动画类
    setTimeout(() => {
        statusIndicator.classList.remove('alarm-animation', 'normal-animation');
    }, 600);
}

// 更新传感器数据
function updateSensorData(sensorData: any) {
    // 更新烟雾传感器状态
    smokeValue.textContent = sensorData.is_smoke ? "检测到烟雾" : "正常";
    smokeValue.className = sensorData.is_smoke ? "sensor-value alarm" : "sensor-value normal";

    // 更新火焰传感器状态
    flameValue.textContent = sensorData.is_flame ? "检测到火焰" : "正常";
    flameValue.className = sensorData.is_flame ? "sensor-value alarm" : "sensor-value normal";

    // 更新置信度
    confidenceValue.textContent = `${(sensorData.fusion_confidence * 100).toFixed(1)}%`;

    // 更新系统状态
    systemState = sensorData.is_alarm ? "alarm" : "normal";

    // 更新喷头状态
    sprayerState = sensorData.is_alarm ? "open" : "closed";
    sprayerValue.textContent = sprayerState === "open" ? "开启" : "关闭";
    sprayerValue.className = sprayerState === "open" ? "sensor-value alarm" : "sensor-value normal";

    // 更新UI
    updateSystemStateUI();
}

// 导出函数供mqtt.ts使用（通过回调）
export function updateSystemState(data: any) {
    // 解析传感器数据
    if (typeof data === "string") {
        try {
            data = JSON.parse(data);
        } catch (e) {
            return;
        }
    }

    // 更新传感器数据
    updateSensorData(data);

    // 记录状态变化
    const statusMsg = systemState === "alarm" ? "火灾报警" : "系统恢复正常";
    addMessageLog(`${statusMsg} - 烟雾: ${data.is_smoke ? "检测到" : "正常"}, 火焰: ${data.is_flame ? "检测到" : "正常"}, 置信度: ${(data.fusion_confidence * 100).toFixed(1)}%`);

    // 如果是报警状态，添加到报警记录
    if (systemState === "alarm") {
        addAlarmLog("fire_alarm", "active", new Date().toISOString());
    }
}

// 添加日志
function addMessageLog(message: string) {
    const now = new Date();
    const timeString = now.toLocaleTimeString();
    const logEntry = document.createElement("p");
    logEntry.textContent = `[${timeString}] ${message}`;
    messageLog.appendChild(logEntry);
    messageLog.scrollTop = messageLog.scrollHeight;

    // 限制日志数量
    if (messageLog.children.length > 50) {
        messageLog.removeChild(messageLog.firstChild as Node);
    }
}

// 添加报警记录
function addAlarmLog(type: string, status: string, time: string) {
    const now = new Date();
    const timeString = now.toLocaleTimeString();
    const logEntry = document.createElement("div");

    // 设置报警记录样式
    logEntry.className = `alarm-log-entry ${status === "active" ? "alarm" : "normal"}`;

    let alarmType = "火灾报警";
    let alarmStatus = status === "active" ? "报警中" : "已解除";

    logEntry.innerHTML = `
    <div class="alarm-log-time">[${timeString}]</div>
    <div class="alarm-log-info">
      <span class="alarm-type">类型: ${alarmType}</span>
      <span class="alarm-status">状态: ${alarmStatus}</span>
    </div>
  `;

    alarmLog.appendChild(logEntry);
    alarmLog.scrollTop = alarmLog.scrollHeight;

    // 移除空记录提示
    const emptyLog = alarmLog.querySelector('.empty-log');
    if (emptyLog) {
        emptyLog.remove();
    }

    // 限制报警记录数量
    if (alarmLog.children.length > 20) {
        alarmLog.removeChild(alarmLog.firstChild as Node);
    }

    // 添加到系统日志
    addMessageLog(`${alarmType}${alarmStatus}`);
}

// 更新MQTT连接状态
function updateMQTTConnectionStatus(connected: boolean) {
    if (connected) {
        mqttStatus.className = "mqtt-status connected";
        mqttStatus.innerHTML = '<span class="status-dot"></span><span>MQTT 已连接</span>';
        addMessageLog("MQTT已成功连接");
    } else {
        mqttStatus.className = "mqtt-status disconnected";
        mqttStatus.innerHTML = '<span class="status-dot"></span><span>MQTT 未连接</span>';
        addMessageLog("MQTT连接已断开");
    }
}

// 启动应用
initApp();