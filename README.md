# แพลนเนอร์การเรียน (Academic Planner)

ระบบจัดการงานเรียน การบ้าน รายวิชา โปรเจกต์ระยะยาว ไมล์สโตน และกำหนดส่งแบบ **Local-First** สำหรับนักศึกษามหาวิทยาลัย ออกแบบให้เข้าใจง่าย สะอาดตา และใช้งานได้ดีทั้งบน iPhone, iPad และ Desktop

---

## สถาปัตยกรรมและเทคโนโลยีหลัก (Phase 1 / Step 1)

- **Frontend:** React 19 + TypeScript + Vite
- **Styling:** Tailwind CSS v4 (CSS tokens แบบ Warm Cream / Neutral Gray / Pastel Accents)
- **Icons:** Lucide React
- **Local Storage:** Dexie.js (IndexedDB) + `dexie-react-hooks` (ไม่มี Backend, Supabase หรือ Firebase)
- **Localization & Timezone:**
  - ภาษาไทยเป็นภาษาหลักของ UI
  - แสดงผลวันที่ระบบ **พุทธศักราช (พ.ศ.)**
  - วันจันทร์เป็นวันแรกของสัปดาห์ (`weekStartsOn: 1`)
  - เขตเวลาเริ่มต้น `Asia/Bangkok` (`UTC+7`)
- **PWA Readiness:** รองรับ `manifest.webmanifest`, ไอคอน SVG (ปกติ + Maskable) และ Meta Tags สำหรับติดตั้งบน iOS/Android ในเฟสถัดไป

---

## โครงสร้างโฟลเดอร์ (Project Structure)

```text
academic-planner/
├── index.html                      # HTML entry (lang="th", PWA manifest & icons, IBM Plex Sans Thai)
├── package.json
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── vite.config.ts
├── vitest.config.ts
├── public/
│   ├── manifest.webmanifest        # PWA Manifest (standalone, th)
│   └── icons/
│       ├── icon.svg
│       └── icon-maskable.svg
└── src/
    ├── main.tsx                    # Entry point
    ├── App.tsx                     # Root routing & database initialization
    ├── vite-env.d.ts
    ├── styles/
    │   ├── tokens.css              # Design system CSS variables
    │   └── index.css               # Tailwind v4 @import & @theme tokens
    ├── types/
    │   ├── domain.ts               # Subject, Project, Milestone, Task, Subtask, AppSettings
    │   ├── navigation.ts           # Route & NavItem types
    │   ├── database.ts             # IndexedDB status & store counts
    │   └── index.ts
    ├── database/
    │   ├── db.ts                   # Dexie schema (AcademicPlannerDB v1)
    │   ├── bootstrap.ts            # Idempotent initialization of default Thai/B.E./Bangkok settings
    │   ├── persistence.ts          # Browser persistent storage check/request
    │   ├── repositories.ts         # Typed query helpers
    │   └── index.ts
    ├── hooks/
    │   ├── useAppSettings.ts       # Reactive Dexie settings subscription
    │   ├── useBangkokClock.ts      # Asia/Bangkok clock & Monday-first week state
    │   ├── useDatabaseOverview.ts  # Live IndexedDB store counts & Planner slices
    │   ├── useDatabaseReady.ts     # Database startup lifecycle hook
    │   └── index.ts
    ├── utils/
    │   ├── cn.ts                   # Class name helper
    │   ├── colors.ts               # Pastel color palette definitions
    │   ├── date.ts                 # Pure Thai B.E. / Asia/Bangkok / Monday-first date helpers
    │   ├── navigation.ts           # 6 main navigation items
    │   ├── pwa.ts                  # PWA readiness checks
    │   └── index.ts
    ├── components/
    │   ├── layout/                 # AppShell, SidebarNav, MobileHeader, MobileBottomNav, PageHeader
    │   ├── planner/                # WeeklyOverviewCard, TodayTasksCard, UpcomingDeadlinesCard
    │   ├── ui/                     # SurfaceCard, Badge, EmptyState, ModuleFoundationCard
    │   └── index.ts
    ├── pages/
    │   ├── PlannerPage.tsx         # / (Hybrid dashboard layout)
    │   ├── CalendarPage.tsx        # /calendar
    │   ├── SubjectsPage.tsx        # /subjects
    │   ├── ProjectsPage.tsx        # /projects
    │   ├── AllTasksPage.tsx        # /tasks
    │   ├── SettingsPage.tsx        # /settings
    │   └── index.ts
    └── __tests__/
        ├── date.test.ts            # Thai B.E., Asia/Bangkok, Monday-first unit tests
        └── database.test.ts        # IndexedDB schema, bootstrap & persistence unit tests
```

---

## การติดตั้งและคำสั่งใช้งาน (Setup & Scripts)

ต้องมี **Node.js 20+** (แนะนำ v22) และ **npm**

```bash
# 1. ติดตั้ง dependencies
npm install

# 2. รันเซิร์ฟเวอร์พัฒนา (Development server)
npm run dev

# 3. ตรวจสอบ TypeScript
npm run typecheck

# 4. รันชุดทดสอบ (Unit tests)
npm run test

# 5. สร้างไฟล์สำหรับ Production
npm run build
```

---

## ขอบเขตของ Phase 1 / Step 1

เฟสนี้วางโครงสร้างพื้นฐานให้สมบูรณ์และตรวจสอบได้จริง:
- โครงสร้างโปรเจกต์แยกตามหน้าที่อย่างชัดเจน
- ฐานข้อมูล IndexedDB (`AcademicPlannerDB`) พร้อมตาราง `subjects`, `projects`, `milestones`, `tasks`, `subtasks`, `settings`
- ระบบนำทางครบทั้ง 6 ส่วนหลักแบบ Responsive (iPhone / iPad / Desktop)
- หน้า **แพลนเนอร์** โครง Hybrid (ภาพรวมรายสัปดาห์ จ.–อา., งานวันนี้, กำหนดส่งที่ใกล้ถึง) เชื่อมข้อมูลจริงจาก IndexedDB (ไม่มีข้อมูลจำลอง)
- หน้าตรวจสอบสถานะฐานข้อมูลและการตั้งค่าภาษา/ปฏิทินจริงใน `/settings`

ฟีเจอร์การสร้าง/แก้ไขรายวิชา โปรเจกต์ ไมล์สโตน งาน ปฏิทินเต็มรูปแบบ และการสำรอง/กู้คืนไฟล์ JSON จะดำเนินการในเฟสถัดไป
