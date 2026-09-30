{modalFotoAberto && (
  <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-hidden">
    {/* Card do Modal com rolagem interna (max-h-[90vh]) */}
    <div className="w-full max-w-sm bg-cardBg border border-gray-800 rounded-2xl flex flex-col max-h-[90vh] shadow-2xl overflow-hidden">
      
      {/* Cabeçalho Fixo */}
      <div className="flex justify-between items-center text-white px-4 py-3 border-b border-gray-800 shrink-0">
        <h3 className="font-bold text-sm text-brand">Ajustar e Recortar Foto</h3>
        <button 
          onClick={() => setModalFotoAberto(false)} 
          className="text-gray-400 hover:text-white text-lg p-1"
        >
          ✕
        </button>
      </div>

      {/* Conteúdo com Rolagem Vertical */}
      <div className="p-4 overflow-y-auto flex flex-col items-center space-y-4 custom-scrollbar">
        
        {/* Container do Crop */}
        <div 
          className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-full overflow-hidden border-4 border-brand shadow-2xl cursor-grab active:cursor-grabbing bg-gray-900 flex items-center justify-center select-none shrink-0"
          onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
          onTouchStart={(e) => {
            if (e.touches.length === 1) handleStart(e.touches[0].clientX, e.touches[0].clientY)
          }}
        >
          {imagemTempSrc && (
            <img
              ref={imageRef}
              src={imagemTempSrc}
              alt="Recorte"
              onLoad={(e) => {
                const target = e.currentTarget
                const ratio = target.naturalWidth / target.naturalHeight
                if (ratio > 1) {
                  target.style.height = '192px'
                  target.style.width = 'auto'
                } else {
                  target.style.width = '192px'
                  target.style.height = 'auto'
                }
              }}
              className="absolute max-none pointer-events-none object-cover"
              style={{
                transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                transformOrigin: 'center center'
              }}
            />
          )}
          <div className="absolute inset-0 border-2 border-white/20 rounded-full pointer-events-none"></div>
        </div>

        <p className="text-[11px] text-gray-400 text-center">
          Arraste a imagem para centralizar
        </p>

        {/* Controles de Zoom */}
        <div className="w-full space-y-1 bg-gray-900/90 p-3 rounded-xl border border-gray-800 shrink-0">
          <div className="flex justify-between text-xs text-gray-400">
            <span>Zoom</span>
            <span>{zoom.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min="0.5"
            max="3"
            step="0.1"
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            className="w-full accent-brand cursor-pointer"
          />
        </div>
      </div>

      {/* Rodapé Fixado na Parte Inferior com Botões Sem Corte */}
      <div className="p-3 bg-gray-900/50 border-t border-gray-800 flex gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setModalFotoAberto(false)}
          className="w-1/2 bg-gray-800 text-gray-300 font-bold py-2.5 rounded-xl text-xs hover:bg-gray-700 transition-colors"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={confirmarRecorteESalvar}
          className="w-1/2 bg-brand text-black font-bold py-2.5 rounded-xl text-xs hover:opacity-90 shadow-lg transition-transform active:scale-95"
        >
          Salvar Foto
        </button>
      </div>

    </div>
  </div>
)}
