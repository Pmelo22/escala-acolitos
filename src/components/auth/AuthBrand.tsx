import Image from "next/image";

export function AuthBrand() {
  return (
    <div className="pt-12 pb-8 flex flex-col items-center">
      <div className="w-28 h-28 flex items-center justify-center mb-5 overflow-hidden">
        <Image
          src="/icons/logo.png"
          alt="Logo Sistema Angele Dei"
          width={112}
          height={112}
          className="object-contain"
          priority
        />
      </div>
      <p
        className="text-2xl font-bold leading-tight text-center"
        style={{ color: "#8B2635", fontFamily: "'Playfair Display', Georgia, serif" }}
      >
        Sistema Angele Dei
      </p>
    </div>
  );
}