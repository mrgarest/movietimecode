import { useEffect, useState } from 'react';

/**
 * Checks whether the extension is installed.
 * The extension's content script puts its version into the data-movietimecode-extension attribute of <html> at document_start.
 * Always false during SSR and the first render, so hydration matches the server markup.
 */
export function useExtensionInstalled(): boolean {
    const [isInstalled, setInstalled] = useState<boolean>(false);

    useEffect(() => setInstalled(!!document.documentElement.dataset.movietimecodeExtension), []);

    return isInstalled;
}
