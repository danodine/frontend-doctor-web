import React, { useState, useRef } from 'react';
import axiosInstance from '../../utils/axiosInstance';
import Toast, { useToast } from '../ui/Toast';
import { getUserFacingErrorMessage } from '../../utils/errorMessages';

const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024; // 10 MB

export default function AttachmentUpload({ onUploadComplete, onCancel }) {
  const { toast, showToast, hideToast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileSelect = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    if (selectedFile.size > MAX_ATTACHMENT_SIZE) {
      showToast('El archivo no debe superar 10 MB.', 'error');
      e.target.value = '';
      return;
    }

    setFile(selectedFile);

    // Create preview for images
    if (selectedFile.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => setPreview(e.target.result);
      reader.readAsDataURL(selectedFile);
    } else {
      setPreview(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    try {
      setUploading(true);
      
      // Create FormData
      const formData = new FormData();
      formData.append('file', file);

      // Upload file
      const { data } = await axiosInstance.post('/patient-history/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      // Extract attachment info from response
      const attachment = data?.data?.attachment || data?.attachment || data?.data || data;
      
      if (attachment) {
        onUploadComplete({
          _id: attachment._id || attachment.id,
          filename: attachment.filename || file.name,
          url: attachment.url,
          contentType: attachment.contentType || file.type,
          size: attachment.size || file.size,
          uploadedAt: attachment.uploadedAt || new Date().toISOString(),
        });
      } else {
        throw new Error('No attachment data received');
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      showToast(getUserFacingErrorMessage(error, 'Error al subir el archivo.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border bg-white/90 p-4" style={{ borderColor: '#E5E7EB' }}>
      <div className="mb-4">
        <h3 className="mb-2 text-sm font-semibold" style={{ color: '#1C1C1E' }}>
          Subir Archivo
        </h3>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          accept="image/*,.pdf,.doc,.docx"
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full rounded-lg border-2 border-dashed px-4 py-8 text-center text-sm transition-colors hover:bg-gray-50"
          style={{ borderColor: '#CCCCCC', color: '#555' }}
        >
          {file ? file.name : '+ Seleccionar archivo'}
        </button>
      </div>

      {preview && (
        <div className="mb-4">
          <img
            src={preview}
            alt="Preview"
            className="max-h-48 w-full rounded-lg object-contain"
          />
        </div>
      )}

      {file && (
        <div className="mb-4 space-y-2 text-sm" style={{ color: '#555' }}>
          <div>Archivo: {file.name}</div>
          <div>Tamaño: {(file.size / 1024).toFixed(2)} KB</div>
          <div>Tipo: {file.type || 'Desconocido'}</div>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={handleUpload}
          disabled={!file || uploading}
          className="flex-1 rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-50"
          style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
        >
          {uploading ? 'Subiendo...' : 'Subir'}
        </button>
        <button
          onClick={onCancel}
          disabled={uploading}
          className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-50"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.9)',
            color: '#1C1C1E',
            borderColor: '#CCCCCC',
            borderWidth: '1px',
            borderStyle: 'solid',
          }}
        >
          Cancelar
        </button>
      </div>
      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
