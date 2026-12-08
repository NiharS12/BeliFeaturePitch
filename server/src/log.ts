/** Logs never contain message text or full phone numbers. */
export function maskPhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    return digits.length <= 4 ? '••••' : '•••' + digits.slice(-4);
}

export function logEvent(event: string, fields: Record<string, string | number | boolean | undefined> = {}): void {
    console.log(JSON.stringify({ t: new Date().toISOString(), event, ...fields }));
}
