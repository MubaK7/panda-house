/**
 * Lightweight Server-Sent Events (SSE) hub for real-time updates across
 * staff dashboards and customer order tracking pages.
 */
export class EventHub {
  constructor() {
    /** @type {Set<import('express').Response>} */
    this.staffClients = new Set();
    /** @type {Map<string, Set<import('express').Response>>} */
    this.orderClients = new Map();
  }

  addStaffClient(res) {
    this.staffClients.add(res);
    res.on('close', () => {
      this.staffClients.delete(res);
    });
  }

  addOrderClient(orderNo, res) {
    if (!this.orderClients.has(orderNo)) {
      this.orderClients.set(orderNo, new Set());
    }
    this.orderClients.get(orderNo).add(res);
    res.on('close', () => {
      const set = this.orderClients.get(orderNo);
      if (set) {
        set.delete(res);
        if (set.size === 0) this.orderClients.delete(orderNo);
      }
    });
  }

  broadcastStaff(eventName, data) {
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.staffClients) {
      res.write(payload);
    }
  }

  broadcastOrder(orderNo, eventName, data) {
    const set = this.orderClients.get(orderNo);
    if (!set) return;
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of set) {
      res.write(payload);
    }
  }
}
