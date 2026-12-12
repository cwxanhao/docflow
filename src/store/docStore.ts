import { create } from 'zustand'
import { createDocumentState, type DocumentState } from './documentStore'

export const useDocStore = create<DocumentState>()(createDocumentState())
