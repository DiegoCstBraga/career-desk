export {}

type CareerPickerAcceptType = {
  description?: string
  accept: Record<string, string | string[]>
}

type CareerOpenPickerOptions = {
  types?: CareerPickerAcceptType[]
  excludeAcceptAllOption?: boolean
  multiple?: boolean
}

type CareerSavePickerOptions = {
  types?: CareerPickerAcceptType[]
  excludeAcceptAllOption?: boolean
  suggestedName?: string
}

declare global {
  interface Window {
    showOpenFilePicker?: (options?: CareerOpenPickerOptions) => Promise<FileSystemFileHandle[]>
    showSaveFilePicker?: (options?: CareerSavePickerOptions) => Promise<FileSystemFileHandle>
  }

  interface FileSystemHandle {
    queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>
    requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>
  }
}
