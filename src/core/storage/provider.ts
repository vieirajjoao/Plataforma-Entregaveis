import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/src/core/auth';

const DEFAULT_BUCKET = 'entregaveis';
const DEFAULT_DOWNLOAD_TTL_SECONDS = 300; // 5 minutos

let storageClientCache: SupabaseClient | null = null;

function getStorageClient(): SupabaseClient {
    if (storageClientCache) return storageClientCache;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceRoleKey) {
        throw new DomainError(
            'Configuração do provedor de storage incompleta.',
            'STORAGE_CONFIG_ERROR',
            500
        );
    }

    storageClientCache = createClient(url, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });

    return storageClientCache;
}

function getBucketName(): string {
    return process.env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_BUCKET;
}

export async function criarUrlUploadAssinada(storageKey: string) {
    const supabase = getStorageClient();
    const { data, error } = await supabase.storage
        .from(getBucketName())
        .createSignedUploadUrl(storageKey);

    if (error || !data) {
        throw new DomainError(
            `Falha ao gerar URL assinada de upload: ${error?.message ?? 'erro desconhecido'}`,
            'STORAGE_ERROR',
            502
        );
    }

    return {
        storageKey: data.path,
        signedUrl: data.signedUrl,
        token: data.token,
    };
}

export async function criarUrlDownloadAssinada(
    storageKey: string,
    expiresInSeconds = DEFAULT_DOWNLOAD_TTL_SECONDS
): Promise<string> {
    const supabase = getStorageClient();
    const ttlSeguro = Math.min(Math.max(expiresInSeconds, 30), 3600);

    const { data, error } = await supabase.storage
        .from(getBucketName())
        .createSignedUrl(storageKey, ttlSeguro);

    if (error || !data?.signedUrl) {
        throw new DomainError(
            `Falha ao gerar URL assinada de download: ${error?.message ?? 'erro desconhecido'}`,
            'STORAGE_ERROR',
            502
        );
    }

    return data.signedUrl;
}

export async function removerArquivoStorage(storageKey: string): Promise<void> {
    const supabase = getStorageClient();
    const { error } = await supabase.storage.from(getBucketName()).remove([storageKey]);

    if (error) {
        throw new DomainError(
            `Falha ao remover arquivo do storage: ${error.message}`,
            'STORAGE_ERROR',
            502
        );
    }
}