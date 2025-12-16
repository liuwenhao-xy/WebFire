// c:\Users\hp\Desktop\SmartDoor\src\mqtt.ts
declare const mqtt: any;

let client: any = null;

// 定义回调函数类型
type StatusUpdateCallback = (status: boolean) => void;
type LogCallback = (message: string) => void;
type SystemStateCallback = (state: any, additionalData?: any) => void; // 修改为接受任意状态数据
type AlarmEventCallback = (alarmType: string, status: string, time: string) => void;

// 回调函数存储
let mqttStatusCallback: StatusUpdateCallback | null = null;
let logCallback: LogCallback | null = null;
let systemStateCallback: SystemStateCallback | null = null; // 重命名为系统状态回调
let alarmEventCallback: AlarmEventCallback | null = null;

// 设置回调函数类型
type Callbacks = {
  onMQTTStatusChange: (callback: StatusUpdateCallback) => void;
  onLog: (callback: LogCallback) => void;
  onDoorStateChange: (callback: SystemStateCallback) => void; // 保留原有名称以保持兼容性
  onCardEvent: (callback: AlarmEventCallback) => void; // 保留原有名称以保持兼容性
};

// 设置回调函数
export const setCallbacks: Callbacks = {
  onMQTTStatusChange: (callback: StatusUpdateCallback) => {
    mqttStatusCallback = callback;
  },
  onLog: (callback: LogCallback) => {
    logCallback = callback;
  },
  onDoorStateChange: (callback: SystemStateCallback) => {
    systemStateCallback = callback;
  },
  onCardEvent: (callback: AlarmEventCallback) => {
    alarmEventCallback = callback;
  }
};

// 初始化MQTT连接
export const init_mqtt = () => {
  // 初始化时设置连接状态为false
  if (mqttStatusCallback) mqttStatusCallback(false);

  try {
    client = mqtt.connect('ws://172.20.10.2:8080/firealarm/status', {
      reconnectPeriod: 5000, // 重连间隔5秒
      connectTimeout: 3000,   // 连接超时3秒
      keepalive: 60,          // 心跳间隔60秒
      clean: true             // 清除会话
    });

    // 连接状态跟踪
    client.on('connect', () => {
      console.log('Connected to MQTT Broker');
      if (mqttStatusCallback) mqttStatusCallback(true);

      // 订阅ESP32使用的主题
      client.subscribe('firealarm/status');

      // 发送连接成功消息
      client.publish('firealarm/status', JSON.stringify({
        type: 'info',
        message: 'Web client connected',
        timestamp: new Date().toISOString()
      }));

      if (logCallback) logCallback('已连接到MQTT服务器');
    });

    client.on('disconnect', () => {
      console.log('Disconnected from MQTT Broker');
      if (mqttStatusCallback) mqttStatusCallback(false);
    });

    client.on('error', (error: any) => {
      console.error('MQTT Error:', error);
      if (logCallback) logCallback(`MQTT错误: ${error.message}`);
      // 连接错误时设置状态为false
      if (mqttStatusCallback) mqttStatusCallback(false);
    });

    client.on('close', () => {
      console.log('MQTT connection closed');
      if (mqttStatusCallback) mqttStatusCallback(false);
    });

    // 增加一个手动检查连接状态的定时器
    setInterval(() => {
      if (client && client.connected !== true) {
        if (mqttStatusCallback) mqttStatusCallback(false);
      }
    }, 1000); // 每秒检查一次连接状态

    // 处理接收到的消息
    client.on('message', (topic: string, message: any) => {
      const messageStr = message.toString();
      console.log(`Received: ${topic} -> ${messageStr}`);
      if (logCallback) logCallback(`收到消息: ${topic} -> ${messageStr}`);

      try {
        const data = JSON.parse(messageStr);

        // 处理ESP32发布的状态消息
        if (topic === 'firealarm/status') {
          // 处理系统状态（传感器数据）
          if (data.is_smoke !== undefined || data.is_flame !== undefined || data.fusion_confidence !== undefined) {
            // 确保数据结构完整
            const sensorData = {
              is_smoke: data.is_smoke || false,
              is_flame: data.is_flame || false,
              fusion_confidence: data.fusion_confidence || 0,
              is_alarm: data.is_alarm || false,
              timestamp: data.timestamp || new Date().toISOString()
            };

            if (systemStateCallback) systemStateCallback(sensorData);
          }
          // 处理报警事件
          else if (data.type === 'alarm') {
            const alarmType = data.alarm_type || 'fire';
            const status = data.status || 'active';
            const time = data.timestamp || new Date().toISOString();

            if (alarmEventCallback) alarmEventCallback(alarmType, status, time);
          }
        }
      } catch (error) {
        // 如果不是JSON格式的消息，直接处理
        console.log('Received non-JSON message:', messageStr);
      }
    });
  } catch (error: any) {
    console.error('Failed to initialize MQTT:', error);
    if (logCallback) logCallback(`MQTT初始化失败: ${error.message}`);
    if (mqttStatusCallback) mqttStatusCallback(false);
  }
};

// 发送控制指令
export const sendDoorCommand = (command: "open" | "close") => {
  if (!client || !client.connected) {
    if (logCallback) logCallback('MQTT未连接,无法发送指令');
    return false;
  }

  try {
    // 构建ESP32期望的JSON格式指令
    const commandJSON = JSON.stringify({
      command: command === "open" ? "start_spray" : "stop_spray",  // 根据ESP32期望的命令映射
      timestamp: new Date().toISOString(),
      source: "web_interface"
    });

    client.publish('firealarm/control', commandJSON);
    if (logCallback) logCallback(`已发送指令: ${commandJSON}`);
    return true;
  } catch (error: any) {
    if (logCallback) logCallback(`发送指令失败: ${error.message}`);
    return false;
  }
};