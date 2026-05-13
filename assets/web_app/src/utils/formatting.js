export function formatDate(dateStr) {
    if (dateStr == null || dateStr === '-') return '-';

    dateStr = dateStr.replace(
        /\.(\d{3})\d+/,
        ".$1"
    );

    const date = new Date(dateStr)

    return new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}

export function formatBytes(bytes) {
    if (bytes === 0) return "0 B";

    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return `${Math.round(bytes / Math.pow(k, i))} ${sizes[i]}`;
}

export function capitalize(value) {
    value = value.replaceAll('_', ' ')

    return value.charAt(0).toUpperCase() + value.toLowerCase().slice(1)
}

export const formatCpu = (units) => `${units} units (${parseFloat((units / 1024).toFixed(2))} vCPU)`

export const formatMemory = (mib) => `${mib.toLocaleString()} MiB (${parseFloat((mib / 1024).toFixed(3))} GiB)`
