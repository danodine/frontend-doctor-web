import React, { useState } from 'react';

const BLOCK_TYPES = {
  heading: { label: 'Título', icon: 'H' },
  paragraph: { label: 'Párrafo', icon: 'P' },
  list: { label: 'Lista', icon: '•' },
  table: { label: 'Tabla', icon: '⊞' },
  image: { label: 'Imagen', icon: '🖼' },
  divider: { label: 'Divisor', icon: '─' },
};

export default function RichTextEditor({ content, onChange, onAttachmentAdd }) {
  const [blocks, setBlocks] = useState(content?.blocks || []);
  const [editingIndex, setEditingIndex] = useState(null);

  // Update blocks when content prop changes
  React.useEffect(() => {
    if (content?.blocks) {
      setBlocks(content.blocks);
    }
  }, [content]);

  const handleBlocksChange = (newBlocks) => {
    setBlocks(newBlocks);
    onChange({
      type: 'structured',
      blocks: newBlocks,
    });
  };

  const addBlock = (type) => {
    const newBlock = {
      type,
      ...(type === 'heading' && { level: 1, text: '' }),
      ...(type === 'paragraph' && { text: '' }),
      ...(type === 'list' && { listType: 'unordered', items: [''] }),
      ...(type === 'table' && {
        table: {
          headers: ['Columna 1', 'Columna 2'],
          rows: [['', '']],
        },
      }),
      ...(type === 'image' && { attachmentId: null, caption: '' }),
    };
    const newBlocks = [...blocks, newBlock];
    handleBlocksChange(newBlocks);
    setEditingIndex(newBlocks.length - 1);
  };

  const updateBlock = (index, updates) => {
    const newBlocks = [...blocks];
    newBlocks[index] = { ...newBlocks[index], ...updates };
    handleBlocksChange(newBlocks);
  };

  const removeBlock = (index) => {
    const newBlocks = blocks.filter((_, i) => i !== index);
    handleBlocksChange(newBlocks);
    if (editingIndex === index) setEditingIndex(null);
    else if (editingIndex > index) setEditingIndex(editingIndex - 1);
  };

  const moveBlock = (index, direction) => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === blocks.length - 1)
    )
      return;
    const newBlocks = [...blocks];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [newBlocks[index], newBlocks[targetIndex]] = [
      newBlocks[targetIndex],
      newBlocks[index],
    ];
    handleBlocksChange(newBlocks);
    setEditingIndex(targetIndex);
  };

  const renderBlock = (block, index) => {
    const isEditing = editingIndex === index;

    switch (block.type) {
      case 'heading':
        return (
          <div
            key={index}
            className="mb-4 rounded-lg border bg-white p-3"
            style={{ borderColor: '#E5E7EB' }}
          >
            <div className="mb-2 flex items-center justify-between">
              <select
                value={block.level || 1}
                onChange={(e) =>
                  updateBlock(index, { level: parseInt(e.target.value) })
                }
                className="rounded px-2 py-1 text-sm"
                style={{ borderColor: '#CCCCCC' }}
              >
                {[1, 2, 3, 4, 5, 6].map((l) => (
                  <option key={l} value={l}>
                    H{l}
                  </option>
                ))}
              </select>
              <div className="flex gap-1">
                <button
                  onClick={() => moveBlock(index, 'up')}
                  disabled={index === 0}
                  className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
                >
                  ↑
                </button>
                <button
                  onClick={() => moveBlock(index, 'down')}
                  disabled={index === blocks.length - 1}
                  className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
                >
                  ↓
                </button>
                <button
                  onClick={() => removeBlock(index)}
                  className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                >
                  ✕
                </button>
              </div>
            </div>
            <input
              type="text"
              value={block.text || ''}
              onChange={(e) => updateBlock(index, { text: e.target.value })}
              onFocus={() => setEditingIndex(index)}
              placeholder="Título..."
              className="w-full rounded px-2 py-1 text-sm font-semibold outline-none"
              style={{
                fontSize: `${24 - (block.level || 1) * 2}px`,
                color: '#1C1C1E',
              }}
            />
          </div>
        );

      case 'paragraph':
        return (
          <div
            key={index}
            className="mb-4 rounded-lg border bg-white p-3"
            style={{ borderColor: '#E5E7EB' }}
          >
            <div className="mb-2 flex justify-end gap-1">
              <button
                onClick={() => moveBlock(index, 'up')}
                disabled={index === 0}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↑
              </button>
              <button
                onClick={() => moveBlock(index, 'down')}
                disabled={index === blocks.length - 1}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↓
              </button>
              <button
                onClick={() => removeBlock(index)}
                className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                ✕
              </button>
            </div>
            <textarea
              value={block.text || ''}
              onChange={(e) => updateBlock(index, { text: e.target.value })}
              onFocus={() => setEditingIndex(index)}
              placeholder="Escribe un párrafo..."
              rows={4}
              className="w-full rounded px-2 py-1 text-sm outline-none resize-none"
              style={{ color: '#1C1C1E' }}
            />
          </div>
        );

      case 'list':
        return (
          <div
            key={index}
            className="mb-4 rounded-lg border bg-white p-3"
            style={{ borderColor: '#E5E7EB' }}
          >
            <div className="mb-2 flex items-center justify-between">
              <select
                value={block.listType || 'unordered'}
                onChange={(e) =>
                  updateBlock(index, { listType: e.target.value })
                }
                className="rounded px-2 py-1 text-sm"
                style={{ borderColor: '#CCCCCC' }}
              >
                <option value="unordered">Lista sin orden</option>
                <option value="ordered">Lista ordenada</option>
              </select>
              <div className="flex gap-1">
                <button
                  onClick={() => moveBlock(index, 'up')}
                  disabled={index === 0}
                  className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
                >
                  ↑
                </button>
                <button
                  onClick={() => moveBlock(index, 'down')}
                  disabled={index === blocks.length - 1}
                  className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
                >
                  ↓
                </button>
                <button
                  onClick={() => removeBlock(index)}
                  className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="space-y-2">
              {(block.items || ['']).map((item, itemIndex) => (
                <div key={itemIndex} className="flex items-center gap-2">
                  <span className="text-sm" style={{ color: '#555' }}>
                    {block.listType === 'ordered' ? `${itemIndex + 1}.` : '•'}
                  </span>
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => {
                      const newItems = [...(block.items || [])];
                      newItems[itemIndex] = e.target.value;
                      updateBlock(index, { items: newItems });
                    }}
                    onFocus={() => setEditingIndex(index)}
                    placeholder="Elemento de lista..."
                    className="flex-1 rounded px-2 py-1 text-sm outline-none"
                    style={{ color: '#1C1C1E' }}
                  />
                  <button
                    onClick={() => {
                      const newItems = (block.items || []).filter(
                        (_, i) => i !== itemIndex
                      );
                      updateBlock(index, { items: newItems.length ? newItems : [''] });
                    }}
                    className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                onClick={() => {
                  const newItems = [...(block.items || []), ''];
                  updateBlock(index, { items: newItems });
                }}
                className="mt-2 rounded px-3 py-1 text-xs"
                style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
              >
                + Agregar elemento
              </button>
            </div>
          </div>
        );

      case 'table':
        return (
          <div
            key={index}
            className="mb-4 rounded-lg border bg-white p-3"
            style={{ borderColor: '#E5E7EB' }}
          >
            <div className="mb-2 flex justify-end gap-1">
              <button
                onClick={() => moveBlock(index, 'up')}
                disabled={index === 0}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↑
              </button>
              <button
                onClick={() => moveBlock(index, 'down')}
                disabled={index === blocks.length - 1}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↓
              </button>
              <button
                onClick={() => removeBlock(index)}
                className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                ✕
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    {(block.table?.headers || []).map((header, hIndex) => (
                      <th
                        key={hIndex}
                        className="border px-2 py-1 text-left text-sm font-semibold"
                        style={{ borderColor: '#E5E7EB', color: '#1C1C1E' }}
                      >
                        <input
                          type="text"
                          value={header}
                          onChange={(e) => {
                            const newHeaders = [...(block.table?.headers || [])];
                            newHeaders[hIndex] = e.target.value;
                            updateBlock(index, {
                              table: { ...block.table, headers: newHeaders },
                            });
                          }}
                          onFocus={() => setEditingIndex(index)}
                          className="w-full bg-transparent outline-none"
                        />
                      </th>
                    ))}
                    <th className="border px-2 py-1" style={{ borderColor: '#E5E7EB' }}>
                      <button
                        onClick={() => {
                          const newHeaders = [...(block.table?.headers || []), ''];
                          updateBlock(index, {
                            table: { ...block.table, headers: newHeaders },
                          });
                        }}
                        className="text-xs"
                        style={{ color: '#70C1E3' }}
                      >
                        + Col
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(block.table?.rows || []).map((row, rIndex) => (
                    <tr key={rIndex}>
                      {row.map((cell, cIndex) => (
                        <td
                          key={cIndex}
                          className="border px-2 py-1"
                          style={{ borderColor: '#E5E7EB' }}
                        >
                          <input
                            type="text"
                            value={cell}
                            onChange={(e) => {
                              const newRows = [...(block.table?.rows || [])];
                              newRows[rIndex][cIndex] = e.target.value;
                              updateBlock(index, {
                                table: { ...block.table, rows: newRows },
                              });
                            }}
                            onFocus={() => setEditingIndex(index)}
                            className="w-full bg-transparent outline-none text-sm"
                            style={{ color: '#1C1C1E' }}
                          />
                        </td>
                      ))}
                      <td className="border px-2 py-1" style={{ borderColor: '#E5E7EB' }}>
                        <button
                          onClick={() => {
                            const newRows = (block.table?.rows || []).filter(
                              (_, i) => i !== rIndex
                            );
                            updateBlock(index, {
                              table: { ...block.table, rows: newRows.length ? newRows : [[]] },
                            });
                          }}
                          className="text-xs text-red-600"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td
                      colSpan={(block.table?.headers?.length || 0) + 1}
                      className="border px-2 py-1"
                      style={{ borderColor: '#E5E7EB' }}
                    >
                      <button
                        onClick={() => {
                          const newRow = new Array(
                            block.table?.headers?.length || 1
                          ).fill('');
                          const newRows = [...(block.table?.rows || []), newRow];
                          updateBlock(index, {
                            table: { ...block.table, rows: newRows },
                          });
                        }}
                        className="text-xs"
                        style={{ color: '#70C1E3' }}
                      >
                        + Fila
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'image':
        return (
          <div
            key={index}
            className="mb-4 rounded-lg border bg-white p-3"
            style={{ borderColor: '#E5E7EB' }}
          >
            <div className="mb-2 flex justify-end gap-1">
              <button
                onClick={() => moveBlock(index, 'up')}
                disabled={index === 0}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↑
              </button>
              <button
                onClick={() => moveBlock(index, 'down')}
                disabled={index === blocks.length - 1}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↓
              </button>
              <button
                onClick={() => removeBlock(index)}
                className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                ✕
              </button>
            </div>
            {block.attachmentId ? (
              <div className="space-y-2">
                <div className="text-sm" style={{ color: '#555' }}>
                  Imagen adjunta: {block.attachmentId}
                </div>
                <input
                  type="text"
                  value={block.caption || ''}
                  onChange={(e) => updateBlock(index, { caption: e.target.value })}
                  placeholder="Descripción de la imagen..."
                  className="w-full rounded px-2 py-1 text-sm outline-none"
                  style={{ color: '#1C1C1E' }}
                />
              </div>
            ) : (
              <button
                onClick={() => onAttachmentAdd && onAttachmentAdd((attachmentId) => {
                  updateBlock(index, { attachmentId });
                })}
                className="w-full rounded-lg border-2 border-dashed px-4 py-8 text-center text-sm"
                style={{ borderColor: '#CCCCCC', color: '#555' }}
              >
                + Agregar imagen
              </button>
            )}
          </div>
        );

      case 'divider':
        return (
          <div
            key={index}
            className="mb-4 flex items-center gap-2"
          >
            <hr className="flex-1" style={{ borderColor: '#E5E7EB' }} />
            <div className="flex gap-1">
              <button
                onClick={() => moveBlock(index, 'up')}
                disabled={index === 0}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↑
              </button>
              <button
                onClick={() => moveBlock(index, 'down')}
                disabled={index === blocks.length - 1}
                className="rounded px-2 py-1 text-xs hover:bg-gray-100 disabled:opacity-50"
              >
                ↓
              </button>
              <button
                onClick={() => removeBlock(index)}
                className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                ✕
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap gap-2 rounded-lg border bg-white/90 p-3" style={{ borderColor: '#E5E7EB' }}>
        {Object.entries(BLOCK_TYPES).map(([type, { label, icon }]) => (
          <button
            key={type}
            onClick={() => addBlock(type)}
            className="rounded-lg px-3 py-1.5 text-sm font-medium shadow-sm transition-shadow hover:shadow-md"
            style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
            title={label}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      {/* Blocks */}
      <div className="space-y-2">
        {blocks.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center" style={{ borderColor: '#CCCCCC' }}>
            <p className="text-sm" style={{ color: '#555' }}>
              Haz clic en los botones de arriba para agregar contenido
            </p>
          </div>
        ) : (
          blocks.map((block, index) => renderBlock(block, index))
        )}
      </div>
    </div>
  );
}
