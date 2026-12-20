-- provider_kind holds the ProviderKind enum name (EnumType.STRING); setting was never used.
UPDATE connection SET provider_kind = 'AZURE_DEVOPS' WHERE provider_kind = 'azure-devops';
DROP TABLE setting;
