interface WebGLErrorFallbackProps {
  onRetry: () => void;
}

export function WebGLErrorFallback({ onRetry }: WebGLErrorFallbackProps) {
  return (
    <div className="w-full h-full flex items-center justify-center bg-black">
      <div className="text-center max-w-md p-8">
        <div className="text-6xl mb-6">⚠</div>
        <h2 className="text-xl font-bold mb-3">Графичната система не е достъпна</h2>
        <p className="text-white/60 mb-6 text-sm">
          Браузърът не може да инициализира WebGL. Това може да се дължи на хардуерни ограничения
          или на липса на GPU драйвери.
        </p>
        <button
          onClick={onRetry}
          className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2 rounded-lg transition-colors cursor-pointer"
        >
          Опитай отново
        </button>
      </div>
    </div>
  );
}
