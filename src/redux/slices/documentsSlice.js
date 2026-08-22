// src/redux/slices/documentsSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "../../utils/axiosInstance";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";

// Upload document
export const uploadDocument = createAsyncThunk(
  "documents/uploadDocument",
  async ({ file, documentType }, { rejectWithValue }) => {
    try {
      const formData = new FormData();
      formData.append("document", file);
      formData.append("documentType", documentType);

      const { data } = await axiosInstance.post("/doctors/me/documents", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      return data?.data?.document || data?.document;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo subir el documento.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Fetch doctor documents
export const fetchDoctorDocuments = createAsyncThunk(
  "documents/fetchDoctorDocuments",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.get("/doctors/me/documents");
      return {
        documents: data?.data?.documents || data?.documents || [],
        verificationStatus: data?.data?.verificationStatus || data?.verificationStatus || "pending",
        isVerified: data?.data?.isVerified || data?.isVerified || false,
        documentStatus: data?.data?.documentStatus || data?.documentStatus || "none",
        documentReviewNotes: data?.data?.documentReviewNotes || data?.documentReviewNotes || "",
      };
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudieron cargar los documentos.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Request (re)review of the uploaded documents (e.g. after a rejection).
export const requestDocumentReview = createAsyncThunk(
  "documents/requestDocumentReview",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.post("/doctors/me/documents/request-review");
      return {
        documentStatus: data?.data?.documentStatus || "pending",
        documentReviewNotes: data?.data?.documentReviewNotes ?? "",
        isVerified: data?.data?.isVerified ?? false,
      };
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo solicitar la aprobación.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Request a change to an already-approved document (needs admin review).
export const requestDocumentChange = createAsyncThunk(
  "documents/requestDocumentChange",
  async ({ documentId, file }, { rejectWithValue, dispatch }) => {
    try {
      const formData = new FormData();
      formData.append("document", file);
      await axiosInstance.post(
        `/doctors/me/documents/${documentId}/request-change`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      if (typeof axiosInstance.clearCache === "function") {
        axiosInstance.clearCache("/doctors/me/documents");
      }
      dispatch(fetchDoctorDocuments());
      return documentId;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo solicitar el cambio del documento.");
      return rejectWithValue(errorMsg);
    }
  }
);

// Delete document
export const deleteDocument = createAsyncThunk(
  "documents/deleteDocument",
  async (documentId, { rejectWithValue, dispatch }) => {
    try {
      await axiosInstance.delete(`/doctors/me/documents/${documentId}`);
      // Clear cache so refetch returns list without deleted doc
      if (typeof axiosInstance.clearCache === "function") {
        axiosInstance.clearCache("/doctors/me/documents");
      }
      dispatch(fetchDoctorDocuments());
      return documentId;
    } catch (err) {
      const errorMsg = getUserFacingErrorMessage(err, "No se pudo eliminar el documento.");
      return rejectWithValue(errorMsg);
    }
  }
);

const initialState = {
  documents: [],
  verificationStatus: "pending",
  isVerified: false,
  documentStatus: "none",
  documentReviewNotes: "",
  loading: {
    upload: false,
    fetch: false,
    delete: false,
    requestReview: false,
  },
  error: {
    upload: null,
    fetch: null,
    delete: null,
    requestReview: null,
  },
};

const documentsSlice = createSlice({
  name: "documents",
  initialState,
  reducers: {
    clearDocumentsError: (state, action) => {
      const key = action.payload;
      if (key) {
        state.error[key] = null;
      } else {
        Object.keys(state.error).forEach((k) => {
          state.error[k] = null;
        });
      }
    },
  },
  extraReducers: (builder) => {
    // Upload document
    builder
      .addCase(uploadDocument.pending, (state) => {
        state.loading.upload = true;
        state.error.upload = null;
      })
      .addCase(uploadDocument.fulfilled, (state, action) => {
        state.loading.upload = false;
        if (action.payload && typeof action.payload === "object") {
          if (!state.documents.some((d) => d._id === action.payload._id)) {
            state.documents.push(action.payload);
          }
        }
        // Uploading (re)enters the document review queue unless already active.
        if (state.documentStatus !== "approved") {
          state.documentStatus = "pending";
        }
      })
      .addCase(uploadDocument.rejected, (state, action) => {
        state.loading.upload = false;
        state.error.upload = action.payload;
      });

    // Fetch documents
    builder
      .addCase(fetchDoctorDocuments.pending, (state) => {
        state.loading.fetch = true;
        state.error.fetch = null;
      })
      .addCase(fetchDoctorDocuments.fulfilled, (state, action) => {
        state.loading.fetch = false;
        state.documents = action.payload.documents;
        state.verificationStatus = action.payload.verificationStatus;
        state.isVerified = action.payload.isVerified;
        state.documentStatus = action.payload.documentStatus;
        state.documentReviewNotes = action.payload.documentReviewNotes;
      })
      .addCase(fetchDoctorDocuments.rejected, (state, action) => {
        state.loading.fetch = false;
        state.error.fetch = action.payload;
      });

    // Delete document
    builder
      .addCase(deleteDocument.pending, (state) => {
        state.loading.delete = true;
        state.error.delete = null;
      })
      .addCase(deleteDocument.fulfilled, (state, action) => {
        state.loading.delete = false;
        state.documents = state.documents.filter((doc) => doc._id !== action.payload);
      })
      .addCase(deleteDocument.rejected, (state, action) => {
        state.loading.delete = false;
        state.error.delete = action.payload;
      });

    // Request review (resubmit)
    builder
      .addCase(requestDocumentReview.pending, (state) => {
        state.loading.requestReview = true;
        state.error.requestReview = null;
      })
      .addCase(requestDocumentReview.fulfilled, (state, action) => {
        state.loading.requestReview = false;
        state.documentStatus = action.payload.documentStatus;
        state.documentReviewNotes = action.payload.documentReviewNotes;
        state.isVerified = action.payload.isVerified;
      })
      .addCase(requestDocumentReview.rejected, (state, action) => {
        state.loading.requestReview = false;
        state.error.requestReview = action.payload;
      });
  },
});

export const { clearDocumentsError } = documentsSlice.actions;
export default documentsSlice.reducer;
