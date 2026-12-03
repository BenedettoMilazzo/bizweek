<!DOCTYPE html>
<html lang="it">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,follow">
    <title>{{ $title ?? 'Errore' }} | BizWeek</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Plus+Jakarta+Sans:wght@700;800&display=swap" rel="stylesheet">
    <style>
        :root { --brand-primary:#2D46E6; --brand-accent:#FF6A3D; --brand-night:#0E1A33; --surface:#F8FAFC; --line:#E2E8F0; }
        * { box-sizing: border-box; }
        body {
            margin: 0; min-height: 100vh; display: grid; place-items: center;
            font-family: Inter, system-ui, sans-serif; color: #0F172A; background: var(--surface);
            padding: 1.5rem;
        }
        .card {
            width: min(520px, 100%); background: #fff; border: 1px solid var(--line);
            border-radius: 1.25rem; padding: 2rem 1.75rem; text-align: center;
            box-shadow: 0 18px 48px rgba(14,26,51,.08); position: relative;
        }
        .code {
            position: absolute; top: .9rem; right: 1rem; font-size: .78rem; font-weight: 800;
            letter-spacing: .08em; color: #64748B; background: #F1F5F9; border-radius: 999px;
            padding: .2rem .55rem;
        }
        h1 {
            font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-size: 1.7rem; font-weight: 800;
            color: var(--brand-night); margin: .4rem 0 .65rem;
        }
        p { color: #64748B; margin: 0 0 .75rem; line-height: 1.5; }
        .actions { display: flex; flex-wrap: wrap; gap: .55rem; justify-content: center; margin-top: 1.25rem; }
        a.btn {
            display: inline-flex; align-items: center; justify-content: center; gap: .35rem;
            text-decoration: none; font-weight: 600; border-radius: .75rem; padding: .55rem 1rem;
            border: 1px solid transparent;
        }
        a.btn-primary { background: var(--brand-primary); color: #fff; }
        a.btn-accent { background: linear-gradient(135deg, #FF8A5B, var(--brand-accent)); color: #fff; }
        a.btn-light { background: #F8FAFC; color: #334155; border-color: var(--line); }
    </style>
</head>
<body>
    <main class="card">
        <div class="code">{{ $code }}</div>
        <h1>{{ $title }}</h1>
        <p>{{ $message }}</p>
        <div class="actions">
            <a class="btn btn-accent" href="{{ rtrim(config('app.frontend_url', config('app.url')), '/') }}/">Torna alla home</a>
            <a class="btn btn-light" href="{{ rtrim(config('app.frontend_url', config('app.url')), '/') }}/contatti">Contatti</a>
        </div>
    </main>
</body>
</html>
