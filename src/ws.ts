
export const init_ws_connection = () => {
const ws = new WebSocket("ws://172.20.10.2:8080/firealarm/status");

ws.onopen = () => {
    console.log("WebSocket connected");
};

ws.onmessage = (event) => {
    console.log("Fire alarm status:", event.data);
    try {
        const data = JSON.parse(event.data);
        // 处理火灾报警系统的WebSocket消息
        if (data.is_smoke !== undefined || data.is_flame !== undefined) {
            console.log("Sensor data received:", data);
            // 可以在这里添加额外的处理逻辑
        }
    } catch (error) {
        console.error("Error parsing WebSocket message:", error);
    }
};

ws.onclose = (event) => {
    console.log("WebSocket closed:", event);
};

ws.onerror = (err) => {
    console.error("WebSocket error:", err);
};}