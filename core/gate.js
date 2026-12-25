// 개인정보를 소리 내도 되는지 정하는 관문.
// 답은 세 가지: 'full' 전부 읽기, 'mask' 가리고 읽기, 'ask' 먼저 물어보기.

const H = 3600_000;
const DAY = 24 * H;
const ALONE_MAX = 2 * H;
const HABIT_DAYS = 3;
const HABIT_WINDOW = 21 * DAY;

export class PrivacyGate {
  /** @param {{store:{get,set}, now?:()=>number}} o */
  constructor({ store, now = Date.now }) {
    this.store = store;
    this.now = now;
    this.trust = null; // {how:'earphones'|'alone'|'company', device, until}
    this.habits = [];  // {device, hour, day, at}
    this.hours = 5;
    this.useHabits = true;
  }
  async load() {
    this.habits = (await this.store.get('gate.habits')) ?? [];
    this.hours = (await this.store.get('gate.hours')) ?? 5;
    this.useHabits = (await this.store.get('gate.useHabits')) ?? true;
  }

  /** @param {number} level 1 또는 2  @param {{headphones:boolean|null,name?:string}} route */
  decide(level, route) {
    const t = this.trust;
    if (t && this.now() < t.until) {
      if (t.how === 'company') {
        // 이어폰을 새로 끼웠다면 상황이 바뀐 것이므로 다시 묻는다
        return route.headphones === true && !t.hadHeadphones ? { action: 'ask' } : { action: 'mask' };
      }
      if (t.how === 'alone') return { action: 'full' };
      if (t.how === 'earphones' && route.headphones !== false && (route.name ?? '') === t.device) return { action: 'full' };
    }
    if (level < 2 && this.useHabits && this.isHabit(route)) return { action: 'full', habit: true };
    return { action: 'ask' };
  }

  /** 사용자가 대답했을 때 */
  async confirm(how, route) {
    const span = how === 'alone' || how === 'earphones' && route.headphones == null /* 빠진 것을 알 수 없는 기기 */ ? Math.min(ALONE_MAX, this.hours * H) : how === 'company' ? 2 * H : this.hours * H;
    this.trust = { how, device: route.name ?? '', until: this.now() + span, hadHeadphones: route.headphones === true };
    const d = new Date(this.now());
    if (how === 'earphones' && route.headphones === true && route.name) {
      const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      if (!this.habits.some((h) => h.day === day && h.device === route.name && near(h.hour, d.getHours()))) {
        this.habits.push({ device: route.name, hour: d.getHours(), day, at: this.now() });
      }
    } else if (how === 'company') {
      // 같은 기기, 같은 시간대인데 옆에 사람이 있었다면 그 습관은 믿을 수 없다
      this.habits = this.habits.filter((h) => !(h.device === (route.name ?? '') && near(h.hour, d.getHours())));
    }
    this.habits = this.habits.filter((h) => this.now() - h.at < HABIT_WINDOW).slice(-200);
    await this.store.set('gate.habits', this.habits);
  }

  isHabit(route) {
    if (route.headphones !== true || !route.name) return false;
    const hour = new Date(this.now()).getHours();
    const days = new Set(this.habits
      .filter((h) => h.device === route.name && near(h.hour, hour) && this.now() - h.at < HABIT_WINDOW)
      .map((h) => h.day));
    return days.size >= HABIT_DAYS;
  }

  /** 이어폰이 빠지거나 바뀌면 믿음을 거둔다. 말을 멈춰야 하면 true */
  routeChanged(route) {
    const t = this.trust;
    const lost = route.headphones !== true;
    if (t?.how === 'earphones' && (lost || (route.name ?? '') !== t.device)) this.trust = null;
    return lost;
  }
  forgetNow() { this.trust = null; }
  async forgetHabits() { this.habits = []; await this.store.set('gate.habits', []); }
  async setHours(h) { this.hours = h; this.trust = null; await this.store.set('gate.hours', h); }
  async setUseHabits(v) { this.useHabits = v; await this.store.set('gate.useHabits', v); }
}

const near = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 24 - d) <= 1; };
