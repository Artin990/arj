import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[75dvh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-[26px] bg-[#fff4d9] text-[28px] font-black text-[#0f2449]">
        ۴۰۴
      </div>
      <h1 className="text-[20px] font-black text-[#0f2449]">صفحه یافت نشد</h1>
      <Link
        href="/"
        className="arj-btn-primary inline-flex items-center px-6 text-[14px]"
      >
        بازگشت به خانه
      </Link>
    </main>
  );
}
