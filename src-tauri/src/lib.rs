use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind};

/// Nombre del archivo SQLite. Debe coincidir con `lib/sqlite.ts`.
const DB_NAME: &str = "depa_data.db";

/// Esquema inicial y migraciones incrementales.
/// NUNCA edites una migración ya publicada (`version: 1`..`version: 9`):
/// `sqlx` valida el checksum en `_sqlx_migrations` y rompería bases existentes.
fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_initial_tables",
            sql: "
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        name TEXT,
        category TEXT,
        subcategory TEXT,
        price REAL,
        priority TEXT,
        bought INTEGER,
        wishlist INTEGER,
        createdAt INTEGER,
        purchaseUrl TEXT,
        imageUrl TEXT,
        imageData TEXT,
        storeName TEXT,
        storeLocation TEXT,
        dimensions TEXT,
        installments TEXT,
        purchaseMonth TEXT,
        notes TEXT,
        brand TEXT,
        model TEXT,
        color TEXT,
        warranty TEXT,
        orderNumber TEXT
      );
      CREATE TABLE IF NOT EXISTS categories (name TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT,
        type TEXT,
        balance REAL,
        color TEXT,
        createdAt INTEGER
      );
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        accountId TEXT,
        destinationAccountId TEXT,
        type TEXT,
        amount REAL,
        date INTEGER,
        category TEXT,
        notes TEXT,
        linkedItemId TEXT
      );
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_savings_goals",
            sql: "CREATE TABLE IF NOT EXISTS savings_goals (id TEXT PRIMARY KEY, name TEXT NOT NULL, targetAmount REAL NOT NULL DEFAULT 0, currentAmount REAL NOT NULL DEFAULT 0, color TEXT NOT NULL DEFAULT 'accent', deadline TEXT, createdAt INTEGER NOT NULL);",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "add_app_prefs_and_indexes",
            sql: "
      CREATE INDEX IF NOT EXISTS idx_goals_created ON savings_goals(createdAt DESC);
      CREATE TABLE IF NOT EXISTS app_prefs (
        key   TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "add_item_options",
            sql: "ALTER TABLE items ADD COLUMN options TEXT;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "add_account_credit_card_dates",
            sql: "
      ALTER TABLE accounts ADD COLUMN closingDay INTEGER;
      ALTER TABLE accounts ADD COLUMN dueDay INTEGER;
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "create_recurring_expenses",
            sql: "
      CREATE TABLE IF NOT EXISTS recurring_expenses (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Servicios',
        amount REAL NOT NULL DEFAULT 0,
        dueDay INTEGER NOT NULL DEFAULT 10,
        frequency TEXT NOT NULL DEFAULT 'mensual',
        accountId TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        lastPaidMonth TEXT,
        notes TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_recurring_due ON recurring_expenses(dueDay ASC);
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "add_multicurrency_support",
            sql: "
      ALTER TABLE accounts ADD COLUMN currency TEXT NOT NULL DEFAULT 'ARS';
      ALTER TABLE items ADD COLUMN currency TEXT NOT NULL DEFAULT 'ARS';
      ALTER TABLE recurring_expenses ADD COLUMN currency TEXT NOT NULL DEFAULT 'ARS';
      ALTER TABLE recurring_expenses ADD COLUMN taxPercent REAL NOT NULL DEFAULT 0;
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "create_debts_table",
            sql: "
      CREATE TABLE IF NOT EXISTS debts (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        creditor TEXT NOT NULL DEFAULT '',
        totalAmount REAL NOT NULL DEFAULT 0,
        paidAmount REAL NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'ARS',
        dueDate TEXT,
        priority TEXT NOT NULL DEFAULT 'media',
        notes TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_debts_created ON debts(createdAt DESC);
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "create_notes_table",
            sql: "
              CREATE TABLE IF NOT EXISTS notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL DEFAULT '',
                checklistJson TEXT NOT NULL DEFAULT '[]',
                isChecklist INTEGER NOT NULL DEFAULT 0,
                color TEXT NOT NULL DEFAULT 'default',
                pinned INTEGER NOT NULL DEFAULT 0,
                archived INTEGER NOT NULL DEFAULT 0,
                tagsJson TEXT NOT NULL DEFAULT '[]',
                createdAt INTEGER NOT NULL,
                updatedAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_notes_pinned_updated ON notes(pinned DESC, updatedAt DESC);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "create_pantry_and_grocery_receipts",
            sql: "
              CREATE TABLE IF NOT EXISTS pantry_items (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                aisle TEXT NOT NULL DEFAULT 'almacen',
                status TEXT NOT NULL DEFAULT 'falta',
                quantity REAL NOT NULL DEFAULT 1,
                unit TEXT NOT NULL DEFAULT 'un',
                netContent REAL,
                healthProfile TEXT NOT NULL DEFAULT 'basico',
                dealType TEXT NOT NULL DEFAULT 'normal',
                regularPrice REAL NOT NULL DEFAULT 0,
                unitPrice REAL NOT NULL DEFAULT 0,
                lastPaidPrice REAL,
                bestPrice REAL,
                bestPriceStore TEXT NOT NULL DEFAULT '',
                preferredStore TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                updatedAt INTEGER NOT NULL,
                createdAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_pantry_status_aisle ON pantry_items(status, aisle);

              CREATE TABLE IF NOT EXISTS grocery_receipts (
                id TEXT PRIMARY KEY,
                store TEXT NOT NULL,
                date INTEGER NOT NULL,
                accountId TEXT,
                transactionId TEXT,
                subtotalRegular REAL NOT NULL DEFAULT 0,
                subtotalAfterItemDeals REAL NOT NULL DEFAULT 0,
                extraDiscount REAL NOT NULL DEFAULT 0,
                totalPaid REAL NOT NULL DEFAULT 0,
                totalSaved REAL NOT NULL DEFAULT 0,
                healthySpend REAL NOT NULL DEFAULT 0,
                basicSpend REAL NOT NULL DEFAULT 0,
                treatSpend REAL NOT NULL DEFAULT 0,
                itemsJson TEXT NOT NULL DEFAULT '[]',
                notes TEXT NOT NULL DEFAULT '',
                createdAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_grocery_receipts_date ON grocery_receipts(date DESC);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "create_task_lists_tasks_and_habits_tables",
            sql: "
              CREATE TABLE IF NOT EXISTS task_lists (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                color TEXT NOT NULL DEFAULT 'accent',
                createdAt INTEGER NOT NULL
              );

              CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                listId TEXT NOT NULL,
                title TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                dueDate TEXT,
                completed INTEGER NOT NULL DEFAULT 0,
                important INTEGER NOT NULL DEFAULT 0,
                subtasksJson TEXT NOT NULL DEFAULT '[]',
                createdAt INTEGER NOT NULL,
                updatedAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_tasks_list_completed ON tasks(listId, completed);

              CREATE TABLE IF NOT EXISTS habits (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                color TEXT NOT NULL DEFAULT 'accent',
                frequencyMode TEXT NOT NULL DEFAULT 'daily',
                daysOfWeekJson TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
                weeklyTarget INTEGER NOT NULL DEFAULT 4,
                completedDatesJson TEXT NOT NULL DEFAULT '[]',
                archived INTEGER NOT NULL DEFAULT 0,
                createdAt INTEGER NOT NULL,
                updatedAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_habits_archived ON habits(archived);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "add_missing_item_transaction_fields",
            sql: "
      ALTER TABLE items ADD COLUMN quantity REAL NOT NULL DEFAULT 1;
      ALTER TABLE items ADD COLUMN shippingCost REAL NOT NULL DEFAULT 0;
      ALTER TABLE transactions ADD COLUMN recurringExpenseId TEXT;
      ALTER TABLE transactions ADD COLUMN createdAt INTEGER;
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "create_study_items_table",
            sql: "
              CREATE TABLE IF NOT EXISTS study_items (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL DEFAULT 'course',
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'pendiente',
                platform TEXT NOT NULL DEFAULT '',
                instructor TEXT NOT NULL DEFAULT '',
                url TEXT NOT NULL DEFAULT '',
                progress INTEGER NOT NULL DEFAULT 0,
                institution TEXT NOT NULL DEFAULT '',
                period TEXT NOT NULL DEFAULT '',
                grade REAL,
                content TEXT NOT NULL DEFAULT '',
                tagsJson TEXT NOT NULL DEFAULT '[]',
                createdAt INTEGER NOT NULL,
                updatedAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_study_items_kind ON study_items(kind);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 14,
            description: "create_personal_projects_table",
            sql: "
              CREATE TABLE IF NOT EXISTS personal_projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                stackJson TEXT NOT NULL DEFAULT '[]',
                status TEXT NOT NULL DEFAULT 'activo',
                priority TEXT NOT NULL DEFAULT 'media',
                localPath TEXT NOT NULL DEFAULT '',
                repoUrl TEXT NOT NULL DEFAULT '',
                liveUrl TEXT NOT NULL DEFAULT '',
                nextAction TEXT NOT NULL DEFAULT '',
                checklistJson TEXT NOT NULL DEFAULT '[]',
                notes TEXT NOT NULL DEFAULT '',
                createdAt INTEGER NOT NULL,
                updatedAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_personal_projects_status ON personal_projects(status);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 15,
            description: "create_health_tables",
            sql: "
              CREATE TABLE IF NOT EXISTS health_meals (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                mealType TEXT NOT NULL DEFAULT 'almuerzo',
                isFavoriteRecipe INTEGER NOT NULL DEFAULT 0,
                isHealthy INTEGER NOT NULL DEFAULT 1,
                ingredientsJson TEXT NOT NULL DEFAULT '[]',
                prepMinutes INTEGER NOT NULL DEFAULT 0,
                date TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                createdAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_health_meals_date ON health_meals(date);

              CREATE TABLE IF NOT EXISTS health_logs (
                id TEXT PRIMARY KEY,
                date TEXT NOT NULL,
                waterGlasses INTEGER NOT NULL DEFAULT 0,
                sleepHours REAL NOT NULL DEFAULT 0,
                energyLevel INTEGER NOT NULL DEFAULT 3,
                weightKg REAL,
                notes TEXT NOT NULL DEFAULT '',
                createdAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_health_logs_date ON health_logs(date);

              CREATE TABLE IF NOT EXISTS health_records (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL DEFAULT 'turno',
                title TEXT NOT NULL,
                specialtyOrSchedule TEXT NOT NULL DEFAULT '',
                date TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pendiente',
                notes TEXT NOT NULL DEFAULT '',
                createdAt INTEGER NOT NULL
              );
              CREATE INDEX IF NOT EXISTS idx_health_records_status ON health_records(status);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 16,
            description: "add_person_environment_to_items",
            // `transactions.category` ya existe desde la migración v1; no se repite.
            sql: "
      ALTER TABLE items ADD COLUMN person TEXT;
      ALTER TABLE items ADD COLUMN environment TEXT;
    ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 17,
            description: "add_savings_goal_currency_notes",
            sql: "
      ALTER TABLE savings_goals ADD COLUMN currency TEXT NOT NULL DEFAULT 'ARS';
      ALTER TABLE savings_goals ADD COLUMN notes TEXT NOT NULL DEFAULT '';
    ",
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let db_path = app.path().app_local_data_dir()?.join(DB_NAME);
            let db_url = format!("sqlite:{}", db_path.to_string_lossy().replace('\\', "/"));

            if let Some(parent) = db_path.parent() {
                std::fs::create_dir_all(parent)?;
            }

            app.handle().plugin(
                tauri_plugin_sql::Builder::default()
                    .add_migrations(&db_url, migrations())
                    .build(),
            )?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
