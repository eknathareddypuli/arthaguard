-- Supabase / PostgreSQL schema matching lib/types.ts. Not used by the MVP, which keeps data in the browser.
-- No PAN, phone, email or account-number columns by design.

create table public.portfolios (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tax_slab_pct  numeric(4,2) not null default 30 check (tax_slab_pct between 0 and 45),
  inflation_pct numeric(4,2) not null default 6  check (inflation_pct between 0 and 25),
  include_cess  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.bank_holdings (
  id                  uuid primary key default gen_random_uuid(),
  portfolio_id        uuid not null references public.portfolios (id) on delete cascade,
  bank_name           text not null check (char_length(bank_name) between 1 and 120),
  scheme_type         text not null check (scheme_type in ('Savings','FD','RD','PPF','SGB','SCSS','SSY','NSC','KVP','MIS','Post Office TD','RBI Bond')),
  principal           numeric(18,2) not null check (principal > 0),
  rate_pct            numeric(5,2) not null check (rate_pct between 0 and 25),
  start_date          date not null,
  maturity_date       date check (maturity_date > start_date),
  tax_slab_pct        numeric(4,2) check (tax_slab_pct between 0 and 45),
  current_value       numeric(18,2) check (current_value > 0),
  original_subscriber boolean not null default false,
  check (scheme_type = 'Savings' or maturity_date is not null),
  check (scheme_type <> 'SGB' or current_value is not null)
);

create table public.fund_holdings (
  id            uuid primary key default gen_random_uuid(),
  portfolio_id  uuid not null references public.portfolios (id) on delete cascade,
  scheme_name   text not null check (char_length(scheme_name) between 1 and 120),
  amfi_code     text check (amfi_code ~ '^[0-9]{5,6}$'),
  category      text not null check (category in ('Large Cap','Flexi Cap','Mid Cap','Small Cap','Equity Hybrid','Other Hybrid','Debt')),
  invested      numeric(18,2) not null check (invested > 0),
  current_value numeric(18,2) not null check (current_value > 0),
  units         numeric(18,4) check (units > 0),
  purchase_date date not null
);

create table public.crypto_holdings (
  id            uuid primary key default gen_random_uuid(),
  portfolio_id  uuid not null references public.portfolios (id) on delete cascade,
  symbol        text not null check (char_length(symbol) between 1 and 20),
  coin_id       text check (coin_id ~ '^[a-z0-9][a-z0-9._-]{0,99}$'),
  quantity      numeric(38,18) not null check (quantity > 0),
  buy_price     numeric(24,8) not null check (buy_price > 0),
  buy_currency  text not null check (buy_currency in ('INR','USDT')),
  venue         text not null check (venue in ('Indian exchange','Offshore exchange','Self-custody wallet')),
  purchase_date date not null
);

create table public.insurance_holdings (
  id              uuid primary key default gen_random_uuid(),
  portfolio_id    uuid not null references public.portfolios (id) on delete cascade,
  policy_name     text not null check (char_length(policy_name) between 1 and 120),
  policy_type     text not null check (policy_type in ('Traditional','ULIP')),
  annual_premium  numeric(18,2) not null check (annual_premium > 0),
  premium_years   int not null check (premium_years between 1 and 60),
  start_date      date not null,
  maturity_date   date not null check (maturity_date > start_date),
  maturity_amount numeric(18,2) not null check (maturity_amount > 0),
  sum_assured     numeric(18,2) not null check (sum_assured > 0),
  surrender_value numeric(18,2) not null check (surrender_value >= 0)
);

create table public.other_holdings (
  id            uuid primary key default gen_random_uuid(),
  portfolio_id  uuid not null references public.portfolios (id) on delete cascade,
  kind          text not null check (kind in ('EPF','NPS','Gold','Gold ETF or fund','Shares and equity ETFs')),
  name          text not null check (char_length(name) between 1 and 120),
  invested      numeric(18,2) not null check (invested > 0),
  current_value numeric(18,2) not null check (current_value > 0),
  rate_pct      numeric(5,2) check (rate_pct between -50 and 50),
  purchase_date date not null,
  check (kind not in ('EPF','NPS') or rate_pct is not null)
);

create index on public.portfolios (user_id);
create index on public.bank_holdings (portfolio_id);
create index on public.fund_holdings (portfolio_id);
create index on public.crypto_holdings (portfolio_id);

alter table public.portfolios      enable row level security;
alter table public.bank_holdings   enable row level security;
alter table public.fund_holdings   enable row level security;
alter table public.crypto_holdings enable row level security;

create policy "own portfolios" on public.portfolios for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own bank holdings" on public.bank_holdings for all to authenticated
  using (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())))
  with check (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())));
create policy "own fund holdings" on public.fund_holdings for all to authenticated
  using (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())))
  with check (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())));
create policy "own crypto holdings" on public.crypto_holdings for all to authenticated
  using (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())))
  with check (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())));

create index on public.insurance_holdings (portfolio_id);
alter table public.insurance_holdings enable row level security;
create policy "own insurance holdings" on public.insurance_holdings for all to authenticated
  using (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())))
  with check (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())));

create index on public.other_holdings (portfolio_id);
alter table public.other_holdings enable row level security;
create policy "own other holdings" on public.other_holdings for all to authenticated
  using (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())))
  with check (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())));
