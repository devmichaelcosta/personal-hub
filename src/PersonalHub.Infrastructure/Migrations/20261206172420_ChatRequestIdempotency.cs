using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PersonalHub.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ChatRequestIdempotency : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "RequestId",
                table: "ChatMensagens",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ChatMensagens_ConversaId_RequestId_Papel",
                table: "ChatMensagens",
                columns: new[] { "ConversaId", "RequestId", "Papel" },
                unique: true,
                filter: "[RequestId] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_ChatMensagens_ConversaId_RequestId_Papel",
                table: "ChatMensagens");

            migrationBuilder.DropColumn(
                name: "RequestId",
                table: "ChatMensagens");
        }
    }
}
